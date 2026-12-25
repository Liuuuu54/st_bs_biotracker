import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { replaceHostEventSubscription } from '../scripts/host.js';
import { getSelfTestResult, mentionsSelfTest } from '../scripts/self_test.js';
import { normalizeReproductiveSettings } from '../scripts/reproductive.js';
import { setDrugCatalogProvider } from '../scripts/repro_effects.js';
import { CARD_REPRODUCTIVE_FIELDS, sanitizeCardSettings } from '../scripts/card_settings.js';
import { PRESET_REPRODUCTIVE_KEYS, WORLD_PRESETS } from '../scripts/world_presets.js';
import { getChatState, getSettings } from '../scripts/state.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { buildTrackerSystemPrompt } from '../scripts/prompts/rules.js';
import { TOOL_DEFINITIONS } from '../scripts/prompts/tool_definitions.js';
import { applyToolCall, setRoutineFetalEventsEnabled } from '../scripts/tools.js';

const random = Math.random;
afterEach(() => { Math.random = random; setDrugCatalogProvider(null); setRoutineFetalEventsEnabled(true); });

const person = (name, stage, day = 0, extra = {}) => ({ name, initialized: true, profile: {
  base: { race: '人类', stage, days: 0, age: 24, isHere: true, vitality: 100, vitalityLevel: 4, psyStress: 0, psyStressLevel: 4, uterinePressure: 0, eggs: 0, sperms: [] },
  pregnant: { pregnantDays: day, effectivePregnantDays: day, fetusesCount: day ? 1 : 0, prenatalCare: 'normal',
    fetuses: day ? [{ embryoId: 1, embryoType: '胎生', race: '人类', fathers: '父', gender: '女', weight: 1, health: 50, conceivedAtDays: 0, tags: [], fusionCheckedWith: [], tendencyAngle: 0 }] : [] },
  bio: { gestationSpeciesSpeed: 1, breedTolerance: 1, birthDifficulty: 1 }, belief: {}, experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {},
  skills: [], talents: [], children: [], notify: {}, ...extra } });
function world(people, mes, level, perspective) {
  setRoutineFetalEventsEnabled(false);
  const ctx = { chatId: 'stick', chat: [{ is_user: false, name: 'N', mes: '很久以前。' }, { is_user: true, name: 'U', mes }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = getSettings(ctx);
  if (level !== undefined) settings.reproductiveSettings = normalizeReproductiveSettings({ ...settings.reproductiveSettings, selfTestLevel: level });
  if (perspective) settings.narrativePerspective = perspective;
  const chat = getChatState(ctx, settings);
  for (const item of people) chat.characters[item.name] = item;
  return { ctx, settings, chat };
}

test('结果照着床天数给：可靠的著床后五天验得出，不太准的等胚前期结束；假孕是阴性', () => {
  const at = (stage, day, key, detail) => getSelfTestResult(person('A', stage, day).profile, key, { implantDay: 20, detail });
  assert.equal(at('胚前期', 24, 'reliable'), '阴性');
  assert.match(at('胚前期', 24, 'reliable', true), /^阴性（其实是还太早/);
  assert.equal(at('胚前期', 25, 'reliable'), '阳性');
  assert.equal(at('胚前期', 30, 'unreliable'), '看不出有孕，但作不得准');
  assert.equal(at('孕早期', 35, 'unreliable'), '看起来像有孕，但作不得准');
  assert.equal(at('假孕期', 0, 'reliable', true), '阴性');
  assert.equal(at('假孕期', 0, 'unreliable'), '结果含糊，说不准');
  assert.equal(at('孕晚期', 250, 'none'), '');
  // 受精还没着床，与没怀孕写得一样，全知旁白也不透露
  assert.equal(at('黄体期', 18, 'reliable', true), at('黄体期', 0, 'reliable', true));
});

test('只有剧情真的在验孕才算提到', () => {
  for (const text of ['她买了验孕棒', '偷偷驗孕', '拿出早孕试纸', '用草药测一测是不是怀孕了', 'took a pregnancy test']) assert.ok(mentionsSelfTest(text), text);
  for (const text of ['她怀孕了', '产检很顺利', '测量身高']) assert.ok(!mentionsSelfTest(text), text);
});

test('主线：没在验就不送结果；在验才送，没有验孕工具的世界不送', () => {
  const people = () => [person('凛', '胚前期', 30)];
  const idle = world(people(), '两人去散步。', 2);
  assert.equal(buildTrackerPayload(idle.ctx, idle.settings, 'mainflow').self_test_results, undefined);
  assert.match(buildMainFlowPrompt(idle.ctx, idle.settings), /自行验孕[\s\S]*写到动手、等待为止/);
  const testing = world(people(), '凛拿出验孕棒。', 2);
  assert.match(buildMainFlowPrompt(testing.ctx, testing.settings), /现在验会看到：凛 阳性/);
  assert.equal(buildTrackerPayload(testing.ctx, testing.settings).self_test_results, undefined, '追踪照正文记，不送答案');
  const none = world(people(), '凛拿出验孕棒。', 0);
  assert.match(buildMainFlowPrompt(none.ctx, none.settings), /自行验孕[\s\S]*本世界不存在/);
  assert.doesNotMatch(buildMainFlowPrompt(none.ctx, none.settings), /现在验会看到/);
});

test('使用者这一句才说要验孕：宿主发出 MESSAGE_SENT 时就算进主线，不必等下一轮', async () => {
  const { ctx, settings } = world([person('凛', '胚前期', 30)], '散步。', 2);
  const handlers = [];
  ctx.event_types = { MESSAGE_SENT: 'message_sent' };
  ctx.eventSource = { on: (type, handler) => handlers.push([type, handler]) };
  let prompt = buildMainFlowPrompt(ctx, settings);
  assert.doesNotMatch(prompt, /现在验会看到/);
  replaceHostEventSubscription(ctx, 'messageSent', undefined, () => { prompt = buildMainFlowPrompt(ctx, settings); });
  ctx.chat.push({ is_user: true, name: 'U', mes: '凛拿出验孕棒。' });
  for (const [type, handler] of handlers) if (type === 'message_sent') handler(ctx.chat.length - 1);
  assert.match(prompt, /现在验会看到：凛 阳性/);
  // 真正的接线在 index.js（浏览器入口，这里载不进来）：订阅还在，而且处理时会重算主线提示
  const entry = readFileSync(new URL('../index.js', import.meta.url), 'utf8');
  assert.match(entry, /'messageSent',\s+globalThis\[MESSAGE_SENT_HANDLER_KEY\],\s+\(\) => updateMainFlowPrompt\(/);
});

test('没设定过的世界照旧由世界观判断，不会突然冒出验孕棒', () => {
  assert.equal(normalizeReproductiveSettings().selfTestLevel, -1);
  assert.equal(normalizeReproductiveSettings({ selfTestLevel: 9 }).selfTestLevel, 2);
  const { ctx, settings } = world([person('凛', '卵泡期')], '散步。');
  assert.match(buildMainFlowPrompt(ctx, settings), /有没有照世界观判断，没有的世界不要写出来/);
});

test('角色视角：只送被点名的人，不顺带透露别人怀孕，也不注明太早', () => {
  const { ctx, settings } = world([person('凛', '胚前期', 21), person('澄', '胚前期', 30)], '凛躲在房里验孕。', 2, 'character');
  assert.deepEqual(buildTrackerPayload(ctx, settings, 'mainflow').self_test_results, { 凛: '阴性' });
});

test('追踪：自己验孕记认知 test，产检工具不再收验孕', () => {
  const prompt = buildTrackerSystemPrompt('', null, { self_test: 'reliable' });
  assert.match(prompt, /method=test[\s\S]*不要用 bsReproductiveExam/);
  const exam = TOOL_DEFINITIONS.find((tool) => tool.name === 'bsReproductiveExam').description;
  assert.match(exam, /她自己验孕[^。]*不记这里/);
});

test('预设的每一项世界基准绑到角色卡都存得住', () => {
  for (const key of PRESET_REPRODUCTIVE_KEYS) assert.ok(CARD_REPRODUCTIVE_FIELDS.includes(key), key);
  for (const { id, reproductiveSettings } of WORLD_PRESETS) {
    assert.ok([0, 1, 2].includes(reproductiveSettings.selfTestLevel), id);
    assert.deepEqual(sanitizeCardSettings({ version: 1, reproductiveSettings }).reproductiveSettings, { ...reproductiveSettings }, id);
  }
});
