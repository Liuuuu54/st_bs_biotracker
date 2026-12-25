// 1.7.6 伴孕反应：资格与知情、固定抽值、分段时间、多人去重、导演与命名、彩蛋、开关、存档与隐私。
import assert from 'node:assert/strict';
import test from 'node:test';

import * as state from '../scripts/state.js';
import { applyToolCall, applyToolCallsResult, listCouvadeBadges, updateNarrativeCues } from '../scripts/tools.js';
import { buildMainFlowCuePrompt, buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { buildCouvadeFlavorPayload, nameHeldSymptoms } from '../scripts/symptom_flavor.js';
import { COUVADE_ITEMS, COUVADE_STAGE_RULES, couvadeDraw, listCouvadeReactions, normalizeCouvade, settleCouvade, syncCouvadeSwitch } from '../scripts/couvade.js';
import { normalizeSireRecord } from '../scripts/sires.js';
import { fetus, setup } from './v175_gestation_samples.mjs';

const DAY = 1440;
const run = (cs, name, args, sourceId = '') => applyToolCall(cs, { name, arguments: args, sourceId });
const bond = (cs, partner, carrier, values, over = {}) => run(cs, 'bsRecordExperience', { female: carrier, action: 'companion', partner, time: '第一天', content: '剧情写明', bond: values, ...over });
const pairOf = (cs, partner = '乙', carrier = 'A') => cs.couvade?.pairs.find((item) => item.partner === partner && item.carrier === carrier);
const keysOf = (cs, name = '乙') => listCouvadeReactions(cs, name).map((item) => item.key).sort();
const profileOf = (cs, name = 'A') => cs.characters[name].profile;

/** A 怀孕，乙是精方；A 自己知道怀孕 */
function couple({ stage = '孕早期', days = 40, key = 'k', marry = true } = {}) {
  const cs = setup([fetus(1, { fathers: '秘密生父' })], { stage, days, pregnant: { pregnancyKey: key, prenatalCare: 'normal' } });
  cs.sires['乙'] = normalizeSireRecord({ race: '人类', age: 30 });
  profileOf(cs).belief = { pregnancyBelief: 'convinced' };
  if (marry) profileOf(cs).experience.marriageMates = ['乙'];
  return cs;
}
/** 只看判定本身：照给定跨度走，不经过整个生理引擎 */
function walk(cs, spans, name = 'A') {
  const last = spans.at(-1);
  cs.minutesPassed = last.toMinute;
  profileOf(cs, name).base.stage = last.stage;
  settleCouvade(cs, { spans: { [name]: spans } });
}
const span = (stage, from, to) => ({ stage, fromMinute: from * DAY, toMinute: to * DAY });
/** 找一个会触发的妊娠：共感契约，跳过基准机率 */
const pactCouple = (options) => { const cs = couple(options); bond(cs, '乙', 'A', { knows: true, empathyPact: true }); return cs; };

test('每个有方向的组合各自均匀抽值；基准 15%，同住、照护各加 15 个百分点', () => {
  const rolls = Array.from({ length: 4000 }, (_, i) => couvadeDraw('roll', `p${i}`, '乙', 'A'));
  for (const [limit, tolerance] of [[0.15, 0.02], [0.3, 0.025], [0.45, 0.03]]) {
    const rate = rolls.filter((value) => value < limit).length / rolls.length;
    assert.ok(Math.abs(rate - limit) < tolerance, `${limit}: ${rate}`);
  }
  assert.notEqual(couvadeDraw('roll', 'p', '乙', 'A'), couvadeDraw('roll', 'p', 'A', '乙'));
});

test('要有关系也要伴侣本人知情：她知情、是生父、同场都不算', () => {
  const cs = couple();
  Object.assign(profileOf(cs).pregnant.fetuses[0], { fathers: '乙', selectedFather: '乙' });
  run(cs, 'bsPassedTime', { day: 3 });
  assert.equal(cs.couvade, undefined, '没有纪录就完全不建资料');
  bond(cs, '乙', 'A', { livingTogether: true, empathyPact: true });
  run(cs, 'bsPassedTime', { day: 3 });
  assert.equal(pairOf(cs).roll, undefined, '不知情不抽');
  bond(cs, '乙', 'A', { knows: true });
  assert.equal(typeof pairOf(cs).roll, 'number');

  const single = couple({ marry: false });
  bond(single, '乙', 'A', { knows: true, empathyPact: true });
  assert.equal(pairOf(single).roll, undefined, '没有交往或婚姻不抽');
  run(single, 'bsRecordExperience', { female: 'A', action: 'date', time: '第一天', partner: '乙' });
  assert.equal(typeof pairOf(single).roll, 'number', '交往记下后才抽');
});

test('抽值整次妊娠固定；资格提升拿原值重比，中了不因同住取消而退回；换一次妊娠重来', () => {
  let key = 0;
  while (!(couvadeDraw('roll', `k${key}`, '乙', 'A') >= 0.15 && couvadeDraw('roll', `k${key}`, '乙', 'A') < 0.3)) key += 1;
  const cs = couple({ key: `k${key}` });
  bond(cs, '乙', 'A', { knows: true });
  const { roll } = pairOf(cs);
  assert.equal(pairOf(cs).hit, undefined);
  run(cs, 'bsPassedTime', { day: 5 });
  assert.equal(pairOf(cs).roll, roll, '过日子不重抽');
  bond(cs, '乙', 'A', { livingTogether: true });
  assert.equal(pairOf(cs).roll, roll);
  assert.equal(pairOf(cs).hit, true);
  bond(cs, '乙', 'A', { livingTogether: false });
  assert.equal(pairOf(cs).hit, true);

  bond(cs, '乙', 'A', { livingTogether: true });
  profileOf(cs).pregnant.pregnancyKey = 'next';
  settleCouvade(cs);
  assert.deepEqual({ ...pairOf(cs) }, { partner: '乙', carrier: 'A', living: true, preg: 'next' }, '知情与抽值跟着上一次妊娠走，同住保留');
});

test('不限精卵方：卵方伴侣、自己也怀孕的人都能伴孕，两个方向各抽各的且不循环', () => {
  const cs = couple({ key: 'ka' });
  const other = couple({ key: 'kb' }).characters.A;
  cs.characters.B = { ...other, name: 'B' };
  profileOf(cs).experience.emotionalMates = ['B'];
  for (const [partner, carrier] of [['B', 'A'], ['A', 'B']]) assert.equal(bond(cs, partner, carrier, { knows: true, empathyPact: true }).applied, true);
  assert.notEqual(pairOf(cs, 'B', 'A').roll, pairOf(cs, 'A', 'B').roll);
  // A 身上的伴孕反应不会当成 A 的真实症状再传回给 B
  cs.couvade.reactions = [{ partner: 'A', carrier: 'B', preg: 'kb', key: 'thirsty', until: 99 * DAY, since: 0 }];
  walk(cs, [span('孕早期', 0, 60)]);
  const early = new Set(COUVADE_STAGE_RULES['孕早期'].pool);
  for (const item of cs.couvade.reactions.filter((entry) => entry.partner === 'B')) assert.ok(early.has(item.key), item.key);
});

test('没有妊娠也没有假孕、胚前期都不出现反应', () => {
  const none = couple({ stage: '黄体期' });
  delete profileOf(none).pregnant.pregnancyKey;
  profileOf(none).pregnant.fetuses = [];
  assert.equal(bond(none, '乙', 'A', { knows: true }).applied, false, '只是谎称怀孕');
  assert.equal(pairOf(none).roll, undefined);
  const embryonic = pactCouple({ stage: '胚前期', days: 14 });
  walk(embryonic, [span('胚前期', 0, 20)]);
  assert.deepEqual(embryonic.couvade.reactions, []);
});

test('各阶段的每日机率与项数照规则；内容出自阶段池', () => {
  const expected = { 孕早期: [0.35, 1, 2], 孕中期: [0.15, 1, 1], 孕晚期: [0.3, 1, 2], 临产期: [0.4, 1, 2], 逾期: [0.4, 1, 2], 产兆前驱: [0.6, 1, 2], 第一产程: [0.75, 1, 3], 第三产程: [0.75, 1, 3] };
  for (const [stage, [chance, min, max]] of Object.entries(expected)) {
    let hits = 0;
    const counts = new Set();
    const total = 1500;
    for (let i = 0; i < total; i += 1) {
      const cs = couple({ stage, key: `${stage}${i}` });
      cs.couvade = { pairs: [{ partner: '乙', carrier: 'A', preg: `${stage}${i}`, knows: true, pact: true }], reactions: [] };
      walk(cs, [span(stage, 0, 1)]);
      const found = cs.couvade.reactions;
      if (!found.length) continue;
      hits += 1;
      counts.add(found.length);
      for (const item of found) assert.ok(COUVADE_STAGE_RULES[stage].pool.includes(item.key));
      const bound = ['产兆前驱', '第一产程', '第三产程'].includes(stage);
      for (const item of found) {
        if (bound) assert.equal(item.stage, stage);
        else assert.ok([1, 2, 3].includes(item.until / DAY - 1));
      }
    }
    assert.ok(Math.abs(hits / total - chance) < 0.045, `${stage} ${hits / total}`);
    assert.deepEqual([...counts].sort(), Array.from({ length: max - min + 1 }, (_, i) => min + i));
  }
});

test('一半从孕者的真实症状共感，增益不传；孕者没有可共感的就用阶段池', () => {
  let shared = 0; let total = 0;
  for (let i = 0; i < 2000; i += 1) {
    const cs = couple({ stage: '孕中期', key: `s${i}` });
    cs.couvade = { pairs: [{ partner: '乙', carrier: 'A', preg: `s${i}`, knows: true, pact: true }], reactions: [] };
    cs.minutesPassed = DAY;
    settleCouvade(cs, { spans: { A: [span('孕中期', 0, 1)] }, listOwn: () => [{ id: 'somatic:headache', type: 'somatic' }, { id: 'boon:sleep', type: 'boon' }, { id: 'blockage:odor', type: 'blockage' }] });
    for (const item of cs.couvade.reactions) { total += 1; if (item.key === 'headache') shared += 1; }
  }
  assert.ok(total > 200 && Math.abs(shared / total - 0.5) < 0.09, `${shared}/${total}`);
});

test('同一段时间一次走完或拆成任意小段，结果一样；重复结算不多抽', () => {
  for (let i = 0; i < 40; i += 1) {
    const plan = [['孕早期', 0, 6.4], ['孕中期', 6.4, 6.7], ['孕晚期', 6.7, 12.3], ['临产期', 12.3, 13.1], ['产兆前驱', 13.1, 13.5], ['第一产程', 13.5, 13.9]];
    const whole = pactCouple({ key: `t${i}` });
    walk(whole, plan.map((item) => span(...item)));
    const split = pactCouple({ key: `t${i}` });
    for (const [stage, from, to] of plan) {
      for (let at = from; at < to - 1e-9; at += 0.25) { walk(split, [span(stage, at, Math.min(to, at + 0.25))]); settleCouvade(split); }
    }
    assert.deepEqual(keysOf(split), keysOf(whole), `t${i}`);
    assert.equal(pairOf(split).stage, pairOf(whole).stage);
  }
});

test('快转整个跨过的阶段至少判一次', () => {
  let hits = 0;
  for (let i = 0; i < 1000; i += 1) {
    const cs = pactCouple({ key: `q${i}` });
    // 孕中期 0.3～0.6 天，没跨过日界
    walk(cs, [span('孕早期', 0, 0.3), span('孕中期', 0.3, 0.6), span('孕晚期', 0.6, 0.61)]);
    if (cs.couvade.reactions.some((item) => COUVADE_STAGE_RULES['孕中期'].pool.includes(item.key))) hits += 1;
  }
  assert.ok(Math.abs(hits / 1000 - 0.15) < 0.04, String(hits));
});

test('产程反应随那个阶段结束；妊娠结束不再新增，其余自然消退', () => {
  let key = 0; let cs;
  do { cs = pactCouple({ stage: '第一产程', days: 280, key: `l${key += 1}` }); } while (!cs.couvade.reactions.length);
  cs.couvade.reactions.push({ partner: '乙', carrier: 'A', preg: `l${key}`, key: 'backache', until: 2 * DAY, since: 0 });
  profileOf(cs).base.stage = '产后恢复';
  delete profileOf(cs).pregnant.pregnancyKey;
  settleCouvade(cs);
  assert.deepEqual(keysOf(cs), ['backache']);
  assert.equal(pairOf(cs).preg, undefined);
  cs.minutesPassed = 2 * DAY;
  assert.deepEqual(keysOf(cs), []);
  settleCouvade(cs);
  assert.deepEqual(cs.couvade.reactions, []);
});

test('走真实引擎：整个孕期到生完，拆法不影响固定抽值，结束后收干净', () => {
  const cs = pactCouple({ days: 250, stage: '孕晚期', key: 'engine' });
  const { roll } = pairOf(cs);
  const seen = new Set();
  for (let day = 0; day < 240 && pairOf(cs).preg === 'engine'; day += 1) {
    run(cs, 'bsPassedTime', { hour: 12 });
    if (pairOf(cs).preg === 'engine') assert.equal(pairOf(cs).roll, roll);
    for (const item of cs.couvade.reactions) seen.add(item.key);
  }
  assert.equal(pairOf(cs).preg, undefined, `阶段 ${profileOf(cs).base.stage}`);
  assert.ok(seen.size > 0);
  run(cs, 'bsPassedTime', { day: 4 });
  assert.deepEqual(cs.couvade.reactions, []);
});

test('走真实引擎：同样十天一次推完、逐日或每 5 小时推，反应相同', () => {
  const random = Math.random;
  // 只固定生理引擎自己的随机（躯体症状等），伴孕抽取不用 Math.random
  Math.random = () => 0.999;
  let seen = 0;
  try {
    for (let i = 0; i < 12; i += 1) {
      const results = [[1, 240], [10, 24], [48, 5]].map(([times, hour]) => {
        const cs = pactCouple({ key: `e${i}`, days: 80 });
        for (let n = 0; n < times; n += 1) run(cs, 'bsPassedTime', { hour });
        assert.equal(cs.minutesPassed, 10 * DAY);
        return { stage: pairOf(cs).stage, reactions: cs.couvade.reactions.map(({ key, until }) => `${key}@${until}`).sort() };
      });
      assert.deepEqual(results[1], results[0]);
      assert.deepEqual(results[2], results[0]);
      seen += results[0].reactions.length;
    }
  } finally { Math.random = random; }
  assert.ok(seen > 0);
});

test('关系完全解除才停止新增：一方的纪录还在就算；既有的照常留到期', () => {
  const cs = pactCouple();
  cs.couvade.reactions = [{ partner: '乙', carrier: 'A', preg: 'k', key: 'nausea', until: 2 * DAY, since: 0 }];
  run(cs, 'bsRecordExperience', { female: 'A', action: 'date', time: '一', partner: '乙' });
  run(cs, 'bsRecordExperience', { female: 'A', action: 'divorce', time: '一', partner: '乙' });
  assert.ok(pairOf(cs).stage, '还在交往');
  run(cs, 'bsRecordExperience', { female: 'A', action: 'breakup', time: '一', partner: '乙' });
  assert.equal(pairOf(cs).stage, undefined);
  assert.deepEqual(keysOf(cs), ['nausea']);
  walk(cs, [span('孕早期', 0, 60)]);
  assert.deepEqual(cs.couvade.reactions, []);
});

test('多个来源合并去重；跟自己的同类症状合并', () => {
  const cs = pactCouple();
  cs.characters.B = { ...couple({ key: 'kb' }).characters.A, name: 'B' };
  profileOf(cs, 'B').experience.emotionalMates = ['乙'];
  bond(cs, '乙', 'B', { knows: true });
  const item = (partner, carrier, key) => ({ partner, carrier, preg: 'x', key, until: 9 * DAY, since: 0 });
  cs.couvade.reactions = [item('乙', 'A', 'nausea'), item('乙', 'B', 'nausea'), item('乙', 'B', 'smell'), item('B', 'A', 'nausea'), item('B', 'A', 'smell')];
  const merged = listCouvadeReactions(cs, '乙');
  assert.deepEqual(merged.map((entry) => [entry.key, entry.sources]), [['nausea', ['A', 'B']], ['smell', ['B']]]);
  profileOf(cs, 'B').pregnant.blockage = { key: 'food', severity: 0.3 };
  profileOf(cs, 'B').immune = {};
  assert.deepEqual(listCouvadeBadges(cs, 'B').map((badge) => badge.id), ['couvade:smell'], '自己也在孕吐：反胃不另列');
});

const quiet = (cs, keys, partner = '乙') => { cs.couvade.reactions = keys.map((key) => ({ partner, carrier: 'A', preg: 'k', key, until: 30 * DAY, since: 0 })); };
const couvadeCues = (cs, floor) => updateNarrativeCues(cs, floor).filter((line) => line.startsWith('伴孕：'));

test('导演：新反应先等命名一轮，只提一次；离场的留到回来；两行之间有间隔', () => {
  const cs = pactCouple();
  quiet(cs, ['nausea']);
  assert.deepEqual(couvadeCues(cs, 10), []);
  assert.equal(cs.couvade.held.partner, '乙');
  const [line] = couvadeCues(cs, 11);
  assert.match(line, /乙跟着怀孕的A起了反应：跟着反胃/);
  assert.doesNotMatch(line, /秘密生父|父亲/);
  cs.couvade.reactions.push({ partner: '乙', carrier: 'A', preg: 'k', key: 'smell', until: 30 * DAY, since: 0 });
  assert.ok(!couvadeCues(cs, 12).some((text) => text.includes('气味')), '间隔没到');
  cs.sires['乙'].isHere = false;
  assert.deepEqual([couvadeCues(cs, 20), couvadeCues(cs, 21)], [[], []]);
  cs.sires['乙'].isHere = true;
  couvadeCues(cs, 22);
  assert.match(couvadeCues(cs, 23)[0], /气味/);
  cs.narrativeDensity = 'story';
  cs.couvade.reactions.push({ partner: '乙', carrier: 'A', preg: 'k', key: 'picky', until: 30 * DAY, since: 0 });
  assert.deepEqual(couvadeCues(cs, 40), [], '剧情优先不给描写层的提示');
});

test('孕者自己还不知道：提示提醒不要点破', () => {
  const cs = pactCouple();
  delete profileOf(cs).belief;
  quiet(cs, ['nausea']);
  couvadeCues(cs, 1);
  assert.match(couvadeCues(cs, 2)[0], /A还没认定自己怀孕，不要点破/);
});

test('彩蛋：反应多过本人的妊娠不适才提；增益不算；隔楼又隔日，不连续推', () => {
  const cs = pactCouple();
  profileOf(cs).immune = {};
  profileOf(cs).pregnant.blockage = { key: 'food', severity: 0.3 };
  profileOf(cs).pregnant.boons = { need: { key: 'pain', since: 0, until: 30 * DAY } };
  const egg = (floor) => couvadeCues(cs, floor).filter((line) => line.includes('比怀孕的A本人还严重'));
  quiet(cs, ['smell']);
  for (const item of cs.couvade.reactions) item.cued = true;
  assert.deepEqual(egg(1), [], '一比一不算');
  quiet(cs, ['smell', 'picky']);
  for (const item of cs.couvade.reactions) item.cued = true;
  assert.equal(egg(2).length, 1);
  assert.deepEqual(egg(3), []);
  assert.deepEqual(egg(30), [], '故事日还没过够');
  cs.minutesPassed = 4 * DAY;
  assert.deepEqual(egg(13), [], '楼数还没过够');
  assert.equal(egg(31).length, 1);
  // 另一个来源的反应不算在 A 头上
  cs.minutesPassed = 9 * DAY;
  cs.couvade.reactions[1].carrier = 'B';
  assert.deepEqual(egg(60), []);
});

test('命名：照伴侣自己的种族，不送怀孕的是谁与父亲；写实世界不发请求；等回应时关掉就作废', async () => {
  const original = globalThis.fetch;
  const bodies = [];
  let during = () => {};
  globalThis.fetch = async (url, options) => {
    bodies.push(JSON.parse(options.body));
    during();
    return { ok: true, status: 200, async text() { return JSON.stringify({ choices: [{ message: { content: JSON.stringify({ names: { 'couvade:nausea': '喉头发烫，吐出一小簇火星。' } }) } }] }); } };
  };
  const settings = { apiUrl: 'https://symptoms.example.test/v1', apiKey: 'k', model: 'm' };
  const held = () => { const cs = pactCouple(); cs.sires['乙'].race = '龙族'; quiet(cs, ['nausea']); updateNarrativeCues(cs, 1); return cs; };
  try {
    const cs = held();
    const payload = JSON.stringify(buildCouvadeFlavorPayload(cs));
    assert.match(payload, /龙族/);
    assert.doesNotMatch(payload, /秘密生父|"A"/);
    const lines = await nameHeldSymptoms(settings, cs);
    assert.equal(bodies.length, 1);
    assert.match(lines.at(-1), /喉头发烫，吐出一小簇火星（跟着反胃/);
    assert.match(listCouvadeBadges(cs, '乙')[0].tooltip, /火星/);
    cs.sires['乙'].race = '精灵';
    updateNarrativeCues(cs, 2);
    assert.equal(listCouvadeBadges(cs, '乙')[0].flavor, '', '换了种族，旧命名不算数');

    const plain = await nameHeldSymptoms({ ...settings, realisticWorld: true }, held());
    assert.equal(bodies.length, 1);
    assert.match(plain.at(-1), /：跟着反胃/);

    const closing = held();
    during = () => syncCouvadeSwitch(closing, false);
    assert.deepEqual((await nameHeldSymptoms(settings, closing)).filter((line) => line.startsWith('伴孕')), []);
    assert.equal(closing.couvade.flavors, undefined);
  } finally { globalThis.fetch = original; }
});

/** 走真实存档路径 */
function chatWith(cs, id = 'couvade') {
  const ctx = { chatId: id, chat: [{ mes: '一', is_user: false }], name1: 'User', extensionSettings: {}, characters: [], getCurrentChatId() { return id; }, saveSettings() {}, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chat = state.getChatState(ctx, settings);
  Object.assign(chat, { characters: cs.characters, sires: cs.sires, couvade: cs.couvade, narrativeCues: cs.narrativeCues || [], minutesPassed: cs.minutesPassed });
  return { ctx, settings, chat };
}

test('设定预设开启、会正规化；关掉后提示、小标、命名、工具参数全部收掉，重开不补抽、过期不复活', () => {
  const cs = pactCouple();
  quiet(cs, ['nausea']);
  updateNarrativeCues(cs, 1);
  updateNarrativeCues(cs, 2);
  cs.couvade.reactions.push({ partner: '乙', carrier: 'A', preg: 'k', key: 'smell', until: 2 * DAY, since: 0 });
  cs.couvade.held = { partner: '乙', keys: ['smell'] };
  const { ctx, settings, chat } = chatWith(cs);
  assert.equal(settings.couvadeEnabled, true);
  const { roll } = pairOf(chat);
  const recordTool = () => JSON.stringify(buildTrackerPayload(ctx, settings, 'manual').available_tools.find((tool) => tool.name === 'bsRecordExperience'));
  assert.match(buildMainFlowCuePrompt(ctx, settings), /伴孕：/);
  assert.match(recordTool(), /companion/);
  assert.equal(buildTrackerPayload(ctx, settings, 'manual').pregnancy_companions[0].knows, true);

  settings.couvadeEnabled = false;
  assert.equal(state.getSettings(ctx).couvadeEnabled, false, '关掉存得住');
  assert.doesNotMatch(buildMainFlowCuePrompt(ctx, settings), /伴孕/);
  assert.doesNotMatch(recordTool(), /companion|伴侣知情|共感|bond/);
  assert.deepEqual(buildTrackerPayload(ctx, settings, 'manual').pregnancy_companions, [{ pregnant: 'A', partner: '乙', knows: true }], '关掉伴孕不抹掉写过的知情');
  assert.deepEqual(listCouvadeBadges(chat, '乙'), []);
  assert.equal(chat.couvade.held, undefined);
  const { logs } = applyToolCallsResult(ctx, { tool_calls: [
    { name: 'bsRecordExperience', arguments: { female: 'A', action: 'companion', partner: '乙', time: '一', content: '写明', bond: { livingTogether: true } } },
    { name: 'bsPassedTime', arguments: { day: 6 } }] });
  assert.equal(logs[0].applied, false);
  assert.ok(!chat.narrativeCues.some((line) => line.startsWith('伴孕')));
  assert.equal(chat.couvade.reactions.length, 2, '关闭期间不抽也不动');

  settings.couvadeEnabled = true;
  state.getChatState(ctx, settings);
  assert.equal(pairOf(chat).roll, roll);
  assert.equal(pairOf(chat).living, undefined);
  assert.deepEqual(keysOf(chat), ['nausea'], '过期的不回来，关闭期间不补');
  assert.ok(!couvadeCues(chat, 50).some((line) => line.includes('起了反应')), '关掉时等着的不重新送');
});

test('关着时走进产程，重开不补抽那一阶段；下一阶段照常', () => {
  let next = 0;
  for (let i = 0; i < 40; i += 1) {
    const cs = pactCouple({ stage: '产兆前驱', days: 280, key: `o${i}` });
    syncCouvadeSwitch(cs, false);
    walk(cs, [span('第一产程', 0, 0.2)]);
    syncCouvadeSwitch(cs, true);
    settleCouvade(cs);
    assert.deepEqual(cs.couvade.reactions, []);
    walk(cs, [span('第二产程', 0.2, 0.3)]);
    next += cs.couvade.reactions.length;
  }
  assert.ok(next > 0);
});

test('快照：抽值、反应、命名都还原；回到开着时的楼层但现在关着，提示不会复活；旧快照没有就清掉', () => {
  const cs = pactCouple();
  quiet(cs, ['nausea', 'smell']);
  cs.couvade.flavors = [{ partner: '乙', identity: '人类|', names: { nausea: '闻到油烟就想吐' } }];
  cs.narrativeCues = ['伴孕：乙跟着怀孕的A起了反应'];
  const { ctx, chat } = chatWith(cs, 'snap');
  const before = JSON.parse(JSON.stringify(chat.couvade));
  const snapshot = state.recordChatStateSnapshot(ctx, chat, { reason: 'test' });
  chat.couvade = undefined;
  chat.narrativeCues = [];
  state.restoreChatStateFromSnapshot(chat, snapshot);
  assert.deepEqual(JSON.parse(JSON.stringify(chat.couvade)), before);
  assert.equal(chat.narrativeCues.length, 1);

  syncCouvadeSwitch(chat, false);
  state.restoreChatStateFromSnapshot(chat, snapshot);
  assert.deepEqual(chat.narrativeCues, []);
  assert.deepEqual(listCouvadeBadges(chat, '乙'), []);
  assert.equal(pairOf(chat).roll, before.pairs[0].roll);

  chat.snapshots = [];
  delete chat.couvade;
  const old = state.recordChatStateSnapshot(ctx, chat, { reason: 'old' });
  chat.couvade = before;
  state.restoreChatStateFromSnapshot(chat, old);
  assert.equal(chat.couvade, undefined);
  assert.equal(normalizeCouvade({ pairs: [{ partner: '乙' }], reactions: 'x' }), null);
});

test('隐私与边界：抽值、反应表不进任何提示词；叙事反应不动伴侣的任何数值', () => {
  const cs = pactCouple();
  quiet(cs, ['nausea']);
  const { ctx, settings, chat } = chatWith(cs, 'private');
  for (const text of [JSON.stringify(buildTrackerPayload(ctx, settings, 'manual')), buildMainFlowPrompt(ctx, settings)]) assert.doesNotMatch(text, /"roll"|"reactions"|"pairs"|跟着反胃/);
  assert.doesNotMatch(buildMainFlowPrompt(ctx, settings), /pregnancy_companions/);

  const make = (withCouvade) => {
    const chatState = couple({ key: 'same' });
    chatState.characters.B = { ...couple({ marry: false }).characters.A, name: 'B' };
    Object.assign(profileOf(chatState, 'B'), { pregnant: { fetuses: [] }, base: { ...profileOf(chatState, 'B').base, stage: '无经期' } });
    profileOf(chatState).experience.marriageMates = ['B'];
    if (withCouvade) { bond(chatState, 'B', 'A', { knows: true, empathyPact: true }); chatState.couvade.reactions = Object.keys(COUVADE_ITEMS).map((key) => ({ partner: 'B', carrier: 'A', preg: 'same', key, until: 99 * DAY, since: 0 })); }
    const random = Math.random;
    let seed = 7;
    Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    try { run(chatState, 'bsPassedTime', { hour: 30 }); } finally { Math.random = random; }
    // 精子池的种子是第一次呼叫工具时抽的，与伴孕无关
    return JSON.stringify(profileOf(chatState, 'B')).replace(/"seed":\d+/g, '');
  };
  assert.equal(make(true), make(false));
});

test('工具：缺依据、未注册、自己对自己、空 bond 都拒绝，且不留痕', () => {
  const cs = couple();
  for (const result of [bond(cs, '路人', 'A', { knows: true }), bond(cs, 'A', 'A', { knows: true }), bond(cs, '乙', 'A', {}), bond(cs, '乙', 'A', { knows: 'yes' }),
    bond(cs, '乙', 'A', { knows: true, roll: true }), bond(cs, '乙', 'A', { knows: true }, { content: '' }), bond(cs, '乙', '没有此人', { knows: true })]) assert.equal(result.applied, false);
  assert.equal(cs.couvade, undefined);
});

test('假孕也能引发伴孕：要伴侣明写相信，用假孕自己的识别码，结束就不再新增；弄假成真不重抽', () => {
  const cs = couple();
  const p = profileOf(cs);
  p.base.stage = '卵泡期';
  p.pregnant = { fetuses: [], fetusesCount: 0 };
  assert.equal(run(cs, 'bsReproductiveIntervention', { female: 'A', effect: 'phase', stage: '假孕期', days: 60 }).applied, true);
  assert.equal(run(cs, 'bsRecordExperience', { female: 'A', action: 'cognition', time: '一', method: 'guess', content: '她骗乙说怀上了' }).applied, true);
  assert.equal(pairOf(cs), undefined, '她说谎不等于伴侣相信');
  assert.equal(bond(cs, '乙', 'A', { knows: true, empathyPact: true }).applied, true);
  const { preg, roll } = pairOf(cs);
  assert.match(preg, /pseudo/);
  assert.equal(typeof roll, 'number');
  let fresh = 0;
  for (let i = 0; i < 40; i += 1) { run(cs, 'bsPassedTime', { day: 1 }); fresh = Math.max(fresh, cs.couvade.reactions.length); }
  assert.ok(fresh > 0);
  assert.equal(pairOf(cs).roll, roll);
  run(cs, 'bsReproductiveIntervention', { female: 'A', effect: 'phase', stage: '月经期' });
  cs.couvade.reactions = [];
  for (let i = 0; i < 30; i += 1) run(cs, 'bsPassedTime', { day: 1 });
  assert.deepEqual(cs.couvade.reactions, []);
});
