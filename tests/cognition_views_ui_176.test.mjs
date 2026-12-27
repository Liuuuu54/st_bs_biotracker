// 1.7.6 玩家只读跨人怀孕认知 UI（cognition_view.js）与 index.js unregisterCharacter 清理的正式单元测试。
import * as toolsApi from '../scripts/tools.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { VIEW_ROW_LIMIT, listPregnancyViewRows, recordPregnancyView } from '../scripts/pregnancy_views.js';
import { collectCrossPersonViews, renderCrossPersonViewsSection } from '../scripts/cognition_view.js';

function makeChatState() {
  const chat = state.createEmptyChatState();
  chat.minutesPassed = 1000;
  return chat;
}

function addFemale(chat, name, { isHere = true, stage = '孕中期' } = {}) {
  const ch = state.createDefaultFemaleState(name);
  ch.initialized = true;
  Object.assign(ch.profile.base, { isHere, stage, race: '人类' });
  Object.assign(ch.profile.pregnant, {
    pregnancyKey: `preg-${name}`,
    pregnantDays: 120,
    effectivePregnantDays: 120,
    fetusesCount: 1,
    fetuses: [{ embryoId: 1, race: '人类', weight: 1, health: 80 }],
  });
  chat.characters[name] = ch;
  return ch;
}

function addPureSire(chat, name, { isHere = true } = {}) {
  chat.sires[name] = { name, race: '人类', isHere };
}

test('separates outgoing views, incoming views, and direction history using real pregnancy_views records', () => {
  const chat = makeChatState();
  addFemale(chat, '甲');
  addFemale(chat, '乙');
  addFemale(chat, '丙');

  const r1 = recordPregnancyView(chat, {
    female: '甲',
    subject: '乙',
    action: 'cognition',
    time: '旅途第一日',
    method: 'informed',
    content: '乙亲口告诉甲自己怀了一胎。',
    pin: true,
    belief: {
      pregnancyBelief: 'convinced',
      gestationDays: 90,
      fetusCount: 1,
      dueDate: '深秋',
      pregnancyHealth: '安稳',
      fetuses: [{ gender: '女', father: '莱昂', alive: true }],
    },
  });
  assert.equal(r1.applied, true, r1.message);

  const r2 = recordPregnancyView(chat, {
    female: '丙',
    subject: '甲',
    action: 'cognition',
    time: '旅途第二日',
    method: 'perception',
    content: '丙看见甲晨吐，怀疑甲怀孕了。',
    belief: { pregnancyBelief: 'suspected' },
  });
  assert.equal(r2.applied, true, r2.message);

  const viewsA = collectCrossPersonViews(chat, '甲');
  assert.equal(viewsA.outgoing.length, 1);
  assert.equal(viewsA.incoming.length, 1);
  assert.equal(viewsA.outgoing[0].holder, '甲');
  assert.equal(viewsA.outgoing[0].subject, '乙');
  assert.equal(viewsA.incoming[0].holder, '丙');
  assert.equal(viewsA.incoming[0].subject, '甲');

  const html = renderCrossPersonViewsSection(viewsA, '甲', { role: 'female', pinBadgeHtml: '<span class="pin">钉</span>' });
  assert.match(html, /data-cross-views-group="outgoing"/);
  assert.match(html, /data-cross-views-group="incoming"/);
  assert.match(html, /甲 → 乙/);
  assert.match(html, /丙 → 甲/);
  assert.match(html, /乙亲口告诉甲自己怀了一胎/);
  assert.match(html, /丙看见甲晨吐，怀疑甲怀孕了/);
  assert.match(html, /方向历史（1 条）/);
  assert.match(html, /认定父：莱昂/);
  assert.match(html, /<span class="pin">钉<\/span>/);
});

test('supports pure sire holders and preserves offscreen participants with explicit badges', () => {
  const chat = makeChatState();
  addFemale(chat, '望舒', { isHere: false });
  addPureSire(chat, '莱昂', { isHere: false });

  const r = recordPregnancyView(chat, {
    female: '莱昂',
    subject: '望舒',
    action: 'cognition',
    time: '昨日',
    method: 'informed',
    content: '离场前听闻望舒已有身孕。',
    belief: { pregnancyBelief: 'convinced', fetusCount: 2 },
  });
  assert.equal(r.applied, true, r.message);

  // 提示词因双方离场不送，但玩家只读 UI 仍完整显示并标明纯精方与离场
  assert.equal(listPregnancyViewRows(chat, { mode: 'gm' }).length, 0);

  const sireHtml = renderCrossPersonViewsSection(chat, '莱昂', { role: 'sire' });
  assert.match(sireHtml, /对他人的看法（1）/);
  assert.match(sireHtml, /莱昂 → 望舒/);
  assert.match(sireHtml, /纯精方/);
  assert.match(sireHtml, /持有人离场/);
  assert.match(sireHtml, /对象离场/);
  assert.equal(sireHtml.includes('别人对她的看法'), false, 'pure sire view must not render incoming section');

  const femaleHtml = renderCrossPersonViewsSection(chat, '望舒', { role: 'female' });
  assert.match(femaleHtml, /别人对她的看法（1）/);
  assert.match(femaleHtml, /莱昂 → 望舒/);
  assert.match(femaleHtml, /纯精方/);
});

test('strictly isolates overlapping substring names (甲 vs 甲乙 vs 小甲)', () => {
  const chat = makeChatState();
  addFemale(chat, '甲');
  addFemale(chat, '甲乙');
  addFemale(chat, '小甲');
  addFemale(chat, '丁');

  recordPregnancyView(chat, {
    female: '甲乙',
    subject: '小甲',
    action: 'cognition',
    time: '今天',
    method: 'guess',
    content: '甲乙对小甲的专属猜测。',
    belief: { pregnancyBelief: 'suspected' },
  });
  recordPregnancyView(chat, {
    female: '甲',
    subject: '丁',
    action: 'cognition',
    time: '今天',
    method: 'informed',
    content: '甲对丁的专属认知。',
    belief: { pregnancyBelief: 'convinced' },
  });

  const viewsA = collectCrossPersonViews(chat, '甲');
  assert.equal(viewsA.outgoing.length, 1);
  assert.equal(viewsA.incoming.length, 0);
  assert.equal(viewsA.outgoing[0].subject, '丁');

  const htmlA = renderCrossPersonViewsSection(viewsA, '甲', { role: 'female' });
  assert.match(htmlA, /甲对丁的专属认知/);
  assert.equal(htmlA.includes('甲乙对小甲的专属猜测'), false, '甲 must not see 甲乙 or 小甲 views');

  const viewsSmallA = collectCrossPersonViews(chat, '小甲');
  assert.equal(viewsSmallA.outgoing.length, 0);
  assert.equal(viewsSmallA.incoming.length, 1);
  assert.equal(viewsSmallA.incoming[0].holder, '甲乙');
});

test('handles empty, null, malformed entries, and prototype-like names safely', () => {
  assert.deepEqual(collectCrossPersonViews(null, '甲'), { outgoing: [], incoming: [] });
  assert.deepEqual(collectCrossPersonViews({}, ''), { outgoing: [], incoming: [] });

  const chat = makeChatState();
  addFemale(chat, 'toString');
  chat.pregnancyViews = [
    null,
    'bad',
    { holder: '', subject: 'toString', belief: { pregnancyBelief: 'convinced' } },
    { holder: 'toString', subject: 'toString', belief: { pregnancyBelief: 'convinced' } },
    { holder: 'constructor', subject: 'toString', belief: null, cognitionRecords: [] },
  ];
  const views = collectCrossPersonViews(chat, 'toString');
  assert.deepEqual(views, { outgoing: [], incoming: [] });

  const emptyFemale = renderCrossPersonViewsSection(views, 'toString', { role: 'female' });
  assert.match(emptyFemale, /暂无跨人怀孕看法记录/);
  const emptySire = renderCrossPersonViewsSection(views, 'toString', { role: 'sire' });
  assert.match(emptySire, /暂无对他人的怀孕看法记录/);
});

test('saved UI data is NOT truncated by the 20-row prompt limit (25 views + 25 saved history entries + compacted summary)', () => {
  const chat = makeChatState();
  addFemale(chat, '观察者');
  for (let i = 1; i <= 25; i += 1) {
    const target = `对象${i}`;
    addFemale(chat, target);
    const res = recordPregnancyView(chat, {
      female: '观察者',
      subject: target,
      action: 'cognition',
      time: `第${i}日`,
      method: 'informed',
      content: `观察者对对象${i}的看法记录`,
      belief: { pregnancyBelief: 'convinced', fetusCount: 1 },
    });
    assert.equal(res.applied, true, res.message);
  }
  // 用默认压缩上限给 对象2 累积 15 条真实方向历史，验证引擎压缩后的更早摘要 + 明细一并展示
  for (let k = 2; k <= 15; k += 1) {
    const res = recordPregnancyView(chat, {
      female: '观察者',
      subject: '对象2',
      action: 'cognition',
      time: `对象2第${k}日`,
      method: 'guess',
      content: `对象2方向第${k}条记录`,
    });
    assert.equal(res.applied, true, res.message);
  }
  // 给 对象1 的已保存记录补充到 25 条，验证 UI 读取保存数据时本身不做 20 笔截断
  const savedTarget1 = chat.pregnancyViews.find((item) => item.holder === '观察者' && item.subject === '对象1');
  for (let k = 2; k <= 25; k += 1) {
    savedTarget1.cognitionRecords.push({
      id: k,
      time: `续记第${k}日`,
      method: 'perception',
      content: `对象1方向第${k}条记录`,
      minutesPassed: 1000 + k,
      pin: false,
    });
  }

  // 引擎提示词受 VIEW_ROW_LIMIT (20) 限制
  assert.equal(listPregnancyViewRows(chat, { mode: 'gm' }).length, VIEW_ROW_LIMIT);
  assert.equal(VIEW_ROW_LIMIT, 20);

  // 玩家只读 UI 保留全部 25 个方向、对象1 的全部 25 条保存历史记录，以及对象2 的压缩更早摘要
  const collected = collectCrossPersonViews(chat, '观察者');
  assert.equal(collected.outgoing.length, 25);
  const target1 = collected.outgoing.find((item) => item.subject === '对象1');
  assert.equal(target1.records.length, 25);
  const target2 = collected.outgoing.find((item) => item.subject === '对象2');
  assert.ok(target2.earlier.includes('更早'), 'compacted direction must render earlier summary');

  const html = renderCrossPersonViewsSection(collected, '观察者', { role: 'female' });
  assert.match(html, /对别人的看法（25）/);
  assert.match(html, /观察者 → 对象1/);
  assert.match(html, /观察者 → 对象25/);
  assert.match(html, /方向历史（25 条）/);
  assert.match(html, /对象1方向第25条记录/);
  assert.match(html, /＋更早摘要/);
});

test('escapes XSS payloads in holder, subject, belief, fetuses, history, and summary', () => {
  const xss = '<img src=x onerror="window.__xss=1"><script>alert(1)</script>"\'&';
  const chat = makeChatState();
  addFemale(chat, xss);
  addFemale(chat, '受试者');
  chat.pregnancyViews = [{
    holder: xss,
    subject: '受试者',
    belief: {
      pregnancyBelief: 'convinced',
      dueDate: xss,
      pregnancyHealth: xss,
      fetuses: [{ id: xss, gender: xss, father: xss, health: xss, position: xss, alive: true }],
    },
    cognitionRecords: [
      { id: 1, time: xss, method: 'informed', content: xss, pin: true },
    ],
    cognitionSummary: { count: 2, from: xss, to: xss, methods: { informed: 2 }, notes: xss },
  }];

  const html = renderCrossPersonViewsSection(chat, '受试者', { role: 'female' });
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('<img '), false);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /&lt;img src=x onerror=&quot;window\.__xss=1&quot;&gt;/);
});

test('index.js unregisterCharacter cleans holder/subject pregnancyViews and couvade, preserves snapshots, and rolls back on save failure', async () => {
  const code = readFileSync(new URL('../index.js', import.meta.url), 'utf8')
    .match(/async function unregisterCharacter\(ctx, name\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(code, 'unregisterCharacter function must exist in index.js');

  const makeRunner = (saveImpl) => {
    const noop = () => {};
    const deps = {
      ...state,
      toolsApi,
      reconcileEggCare: toolsApi.reconcileEggCare,
      cloneValue: structuredClone,
      saveSettingsNow: saveImpl,
      renderStatusPanel: noop,
      renderFullStatePage: noop,
      updateMainFlowPrompt: noop,
    };
    return Function(...Object.keys(deps), `return ${code}`)(...Object.values(deps));
  };

  // 1. 正常注销：移除与 甲 相关的 holder/subject pregnancyViews 与 couvade，保留 乙↔丙 与历史快照
  const ctx = {
    chatId: 'unreg-test',
    chat: [{ is_user: false, mes: '大厅。' }],
    characters: [],
    name1: 'U',
    name2: 'GM',
    extensionSettings: {},
    saveSettings() {},
    saveSettingsDebounced() {},
  };
  const settings = state.getSettings(ctx);
  const chat = state.getChatState(ctx, settings);
  addFemale(chat, '甲');
  addFemale(chat, '乙');
  addFemale(chat, '丙');
  recordPregnancyView(chat, { female: '甲', subject: '乙', action: 'cognition', time: '今日', method: 'informed', content: '甲对乙秘密', belief: { pregnancyBelief: 'convinced' } });
  recordPregnancyView(chat, { female: '丙', subject: '甲', action: 'cognition', time: '今日', method: 'informed', content: '丙对甲秘密', belief: { pregnancyBelief: 'convinced' } });
  recordPregnancyView(chat, { female: '乙', subject: '丙', action: 'cognition', time: '今日', method: 'informed', content: '乙对丙保留', belief: { pregnancyBelief: 'suspected' } });
  chat.couvade = {
    pairs: [
      { partner: '甲', carrier: '乙', living: true, preg: 'preg-乙', knows: true },
      { partner: '丙', carrier: '甲', living: true, preg: 'preg-甲', knows: true },
      { partner: '乙', carrier: '丙', living: true, preg: 'preg-丙', knows: true },
    ],
    reactions: [
      { partner: '甲', carrier: '乙', key: 'nausea', until: 5000 },
      { partner: '丙', carrier: '甲', key: 'drowsy', until: 5000 },
      { partner: '乙', carrier: '丙', key: 'thirsty', until: 5000 },
    ],
    flavors: [
      { partner: '甲', identity: 'human', names: { nausea: '干呕' } },
      { partner: '乙', identity: 'human', names: { thirsty: '口干' } },
    ],
    held: { partner: '甲', keys: ['nausea'] },
  };
  const oldSnapshot = state.recordChatStateSnapshot(ctx, chat, { reason: 'before-unreg' });

  const runOk = makeRunner(async () => {});
  await runOk(ctx, '甲');

  assert.equal(chat.characters['甲'], undefined);
  assert.equal(chat.pregnancyViews.length, 1);
  assert.equal(chat.pregnancyViews[0].holder, '乙');
  assert.equal(chat.pregnancyViews[0].subject, '丙');
  assert.equal(chat.couvade.pairs.length, 1);
  assert.equal(chat.couvade.pairs[0].partner, '乙');
  assert.equal(chat.couvade.reactions.length, 1);
  assert.equal(chat.couvade.reactions[0].partner, '乙');
  assert.equal(chat.couvade.flavors.length, 1);
  assert.equal(chat.couvade.flavors[0].partner, '乙');
  assert.equal(chat.couvade.held, undefined);

  // 同名新角色不继承旧认知
  addFemale(chat, '甲');
  assert.deepEqual(collectCrossPersonViews(chat, '甲'), { outgoing: [], incoming: [] });

  // 历史快照仍可完整回滚
  state.restoreChatStateFromSnapshot(chat, oldSnapshot);
  assert.equal(chat.pregnancyViews.length, 3);
  assert.equal(chat.couvade.pairs.length, 3);
  assert.equal(chat.couvade.reactions.length, 3);

  // 2. 存档失败时完整回滚到 previousChatState（独立会话避免受第 1 步已落盘 unregister 快照干扰）
  const ctxFail = {
    chatId: 'unreg-test-fail',
    chat: [{ is_user: false, mes: '大厅。' }],
    characters: [],
    name1: 'U',
    name2: 'GM',
    extensionSettings: {},
    saveSettings() {},
    saveSettingsDebounced() {},
  };
  const settingsFail = state.getSettings(ctxFail);
  const chatFail = state.getChatState(ctxFail, settingsFail);
  addFemale(chatFail, '甲');
  addFemale(chatFail, '乙');
  addFemale(chatFail, '丙');
  recordPregnancyView(chatFail, { female: '甲', subject: '乙', action: 'cognition', time: '今日', method: 'informed', content: '甲对乙秘密', belief: { pregnancyBelief: 'convinced' } });
  recordPregnancyView(chatFail, { female: '丙', subject: '甲', action: 'cognition', time: '今日', method: 'informed', content: '丙对甲秘密', belief: { pregnancyBelief: 'convinced' } });
  recordPregnancyView(chatFail, { female: '乙', subject: '丙', action: 'cognition', time: '今日', method: 'informed', content: '乙对丙保留', belief: { pregnancyBelief: 'suspected' } });
  chatFail.couvade = {
    pairs: [
      { partner: '甲', carrier: '乙', living: true, preg: 'preg-乙', knows: true },
      { partner: '丙', carrier: '甲', living: true, preg: 'preg-甲', knows: true },
      { partner: '乙', carrier: '丙', living: true, preg: 'preg-丙', knows: true },
    ],
    reactions: [
      { partner: '甲', carrier: '乙', key: 'nausea', until: 5000 },
      { partner: '丙', carrier: '甲', key: 'drowsy', until: 5000 },
      { partner: '乙', carrier: '丙', key: 'thirsty', until: 5000 },
    ],
    flavors: [{ partner: '甲', identity: 'human', names: { nausea: '干呕' } }],
    held: { partner: '甲', keys: ['nausea'] },
  };
  state.recordChatStateSnapshot(ctxFail, chatFail, { reason: 'before-unreg-fail' });

  const runFail = makeRunner(async () => { throw new Error('disk full'); });
  await runFail(ctxFail, '甲');
  const restored = state.getChatState(ctxFail, settingsFail);
  assert.ok(restored.characters['甲'], 'save failure must restore character');
  assert.equal(restored.pregnancyViews.length, 3, 'save failure must restore pregnancyViews');
  assert.equal(restored.couvade.pairs.length, 3, 'save failure must restore couvade pairs');
  assert.equal(restored.couvade.reactions.length, 3, 'save failure must restore couvade reactions');
  assert.equal(restored.couvade.held?.partner, '甲', 'save failure must restore couvade held');
});
