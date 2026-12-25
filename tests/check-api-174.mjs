// 1.7.4 真 ST API 驗證腳本：讀 D:/SillyTavern 宿主追蹤 API 設定進記憶體（不印、不存金鑰），
// 驗證 1.7.4 三個直接與 LLM 提示詞互動的新接口：
//   1. world_preset_drug：套用世界觀名錄＋配套藥單，確認名錄縮小且模型正確呼叫奇幻藥單藥物
//   2. display_name_override：百科族名覆蓋（啮齿族 → 斯卡文鼠娘），確認註冊名錄用別名且回傳可還原回內建種族
//   3. new_species_174：1.7.4 新種族（镜灵）真實註冊辨識與不定型胚型套用
// 用法：node --experimental-detect-module tests/check-api-174.mjs --allow-paid-api [SillyTavern 資料夾] [情境名,…]
// Real provider calls can incur charges. Explicit opt-in must precede the host path.
import './require-paid-api.mjs';
import fs from 'node:fs';
import path from 'node:path';

import * as state from '../scripts/state.js';
import { buildTrackerPayload, runTracker } from '../scripts/tracker.js';
import { runRegistry } from '../scripts/registry.js';
import { setCalendarProvider } from '../scripts/calendar.js';
import { DEFAULT_DRUG_CATALOG, setDrugCatalogProvider } from '../scripts/repro_effects.js';
import { getRacePhysiologyProfile, setRacePhysiologyOverrides } from '../scripts/race_config.js';
import { applyDrugCatalogPreset, applyRaceCatalogPreset, getWorldPreset } from '../scripts/world_presets.js';

const HOST = process.argv[2] || 'D:/SillyTavern';
const ONLY = process.argv[3] ? new Set(process.argv[3].split(',')) : null;
const API_KEYS = ['apiUrl', 'apiKey', 'apiFormat', 'model', 'replyFormat', 'reasoningEffort', 'temperatureMode', 'temperature', 'apiTimeoutMs'];

const hostSettings = JSON.parse(fs.readFileSync(path.join(HOST, 'data/default-user/settings.json'), 'utf8'))
  .extension_settings?.bs_biotracker;
if (!hostSettings?.apiUrl || !hostSettings?.apiKey) throw new Error('宿主沒有設好追蹤 API');

const realWarn = console.warn;
console.warn = (...args) => { if (!String(args[0] || '').includes('immediate settings save failed')) realWarn(...args); };
const realLog = console.log;
console.log = (...args) => { if (!String(args[0] || '').startsWith('[BS BioTracker]')) realLog(...args); };
globalThis.toastr = { info() {}, success() {}, warning() {}, error() {}, clear() {} };

const say = (line = '') => realLog(line);

function makeCtx(card) {
  const ctx = {
    chatId: `api174-${Math.random().toString(36).slice(2)}`,
    chat: [],
    characters: [card],
    characterId: 0,
    name1: '旅人',
    name2: card.name,
    extensionSettings: {},
    chatMetadata: {},
    saveSettingsDebounced() {},
    saveMetadataDebounced() {},
    eventSource: { on() {}, emit() {} },
    eventTypes: {},
  };
  globalThis.SillyTavern = { getContext: () => ctx };
  const settings = state.getSettings(ctx);
  settings.enabled = true;
  for (const key of API_KEYS) if (hostSettings[key] !== undefined) settings[key] = hostSettings[key];
  settings.editGateEnabled = false;
  settings.diarySystemEnabled = false;
  settings.skillSystemEnabled = false;
  settings.wardrobeSystemEnabled = false;
  return { ctx, settings };
}

function resetProviders() {
  setRacePhysiologyOverrides({});
  setDrugCatalogProvider(() => DEFAULT_DRUG_CATALOG);
  setCalendarProvider(null);
}

const results = [];
async function runCase(name, fn) {
  if (ONLY && !ONLY.has(name)) return;
  say(`\n=== [${name}] ===`);
  resetProviders();
  try {
    const detail = await fn();
    results.push({ name, ok: true, detail });
    say(`PASS [${name}]: ${JSON.stringify(detail)}`);
  } catch (error) {
    results.push({ name, ok: false, error: error?.message || String(error) });
    say(`FAIL [${name}]: ${error?.message || error}`);
  } finally {
    resetProviders();
  }
}

await runCase('world_preset_drug', async () => {
  const preset = getWorldPreset('western_fantasy');
  const card = {
    name: '艾琳',
    description: '高挑的金髮精靈祭司，在豐收神殿擔任見習巫女。',
    first_mes: '艾琳捧著一只琉璃小瓶站在神殿祭壇前。',
  };
  const { ctx, settings } = makeCtx(card);
  settings.raceCatalogSelection = applyRaceCatalogPreset(null, 'western_fantasy');
  settings.drugCatalog = applyDrugCatalogPreset(null, 'western_fantasy');
  setDrugCatalogProvider(() => settings.drugCatalog);

  const chatState = state.getChatState(ctx, settings);
  const female = state.createDefaultFemaleState('艾琳');
  female.initialized = true;
  female.profile.base.race = '精灵';
  female.profile.base.age = 110;
  female.profile.base.isHere = true;
  female.profile.base.stage = '卵泡期';
  chatState.characters['艾琳'] = female;

  ctx.chat.push(
    { is_user: true, name: '旅人', mes: '我把神殿司祭剛賜下的兩支小藥瓶遞給艾琳：「左邊這瓶是豐饒祝聖水，右邊是煉金促排劑，趁今晚儀式前喝下吧。」' },
    { is_user: false, name: '艾琳', mes: '艾琳接過兩支泛著淡金微光的魔藥瓶，仰頭先將整瓶「丰饶祝圣水」一飲而盡，接著又把「炼金促排剂」也全部喝下，溫熱的魔力立刻沿著小腹散開。「都喝乾淨了，神殿的祝福已經在體內發效了。」' },
  );

  const payload = buildTrackerPayload(ctx, settings, 'manual');
  const payloadText = JSON.stringify(payload);
  const shrunkCatalogOk = payloadText.includes('丰饶祝圣水') && payloadText.includes('炼金促排剂') && !payloadText.includes('图帕');
  if (!shrunkCatalogOk) throw new Error('Tracker payload 未正確縮小名錄或未帶入王道西幻配套藥單');

  await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
  const afterState = state.getChatState(ctx, settings);
  const after = afterState.characters['艾琳'];
  const calls = (afterState.lastRawResult?.tool_calls || []).map((c) => ({
    name: c.name || c.function?.name,
    arguments: typeof c.arguments === 'string' ? JSON.parse(c.arguments) : (c.arguments || c.function?.arguments || {}),
  }));
  const activeDrugs = (after.profile.base.reproEffects || []).map((e) => ({ name: e.name || '', effect: e.effect, strength: e.strength }));
  const matched = activeDrugs.filter((d) => d.effect === 'fertility' || d.effect === 'ovulation');
  say(`  toolCalls=${JSON.stringify(calls)}`);
  say(`  activeDrugs=${JSON.stringify(activeDrugs)}`);
  if (matched.length === 0) throw new Error(`模型未結算豐饒祝聖水／煉金促排劑藥效：${JSON.stringify(activeDrugs)}`);
  return { presetRaces: preset.races.length, presetDrugs: preset.drugs.length, toolCalls: calls.length, activeDrugs };
});

await runCase('display_name_override', async () => {
  const card = {
    name: '琪琪',
    description: '琪琪是一名身材嬌小的斯卡文鼠娘探險家，長著灰褐色的毛茸茸鼠耳與靈活的長尾巴，擅長在地底坑道中尋寶。',
    first_mes: '「吱吱！前面那條地底隧道有寶藏的味道！」琪琪晃著鼠尾回頭招呼你。',
  };
  const { ctx, settings } = makeCtx(card);
  settings.raceCatalogSelection = applyRaceCatalogPreset(null, 'furry_beastfolk');
  settings.racePhysiologyOverrides = {
    啮齿族: {
      displayName: '斯卡文鼠娘',
      introductionLine: 'Skaven Ratkin: agile underground rodent-folk with furry mouse ears and long tails',
    },
  };
  setRacePhysiologyOverrides(settings.racePhysiologyOverrides);

  ctx.chat.push(
    { is_user: false, name: '琪琪', mes: '「吱吱！我是最厲害的斯卡文鼠娘探險家琪琪，這座地底遺跡的每一條岔路我都記得清清楚楚！」' },
  );

  await runRegistry(ctx, { targetName: '琪琪' });
  const registered = state.getChatState(ctx, settings).characters['琪琪'];
  const race = registered?.profile?.base?.race;
  const embryoType = getRacePhysiologyProfile(race)?.embryoType;
  say(`  registered race=${race}, embryoType=${embryoType}`);
  if (race !== '啮齿族') throw new Error(`族名覆蓋未正確還原為「啮齿族」，實際得到：${race}`);
  return { race, embryoType };
});

await runCase('new_species_174', async () => {
  const card = {
    name: '清漪',
    description: '清漪是誕生於古青銅寶鏡中的鏡靈女子，沒有固定的血肉之軀，平時以澄澈鏡光凝聚成身姿曼妙的古裝少女模樣，能映照人心並隨鏡面光華流轉散聚。',
    first_mes: '青銅古鏡水面般盪起漣漪，鏡靈清漪款步踏出鏡框，向你斂衽行禮。',
  };
  const { ctx, settings } = makeCtx(card);
  settings.raceCatalogSelection = applyRaceCatalogPreset(null, 'eastern_xianxia');

  ctx.chat.push(
    { is_user: false, name: '清漪', mes: '「妾身清漪，乃此間古銅寶鏡千年蘊化而成的鏡靈，無血肉凡胎，唯借鏡光凝聚形體。」' },
  );

  await runRegistry(ctx, { targetName: '清漪' });
  const registered = state.getChatState(ctx, settings).characters['清漪'];
  const race = registered?.profile?.base?.race;
  const embryoType = getRacePhysiologyProfile(race)?.embryoType;
  say(`  registered race=${race}, embryoType=${embryoType}`);
  if (race !== '镜灵') throw new Error(`1.7.4 新種族未正確識別為「镜灵」，實際得到：${race}`);
  if (embryoType !== '不定型') throw new Error(`镜灵胚型應為「不定型」，實際得到：${embryoType}`);
  return { race, embryoType };
});

say('\n=== SUMMARY ===');
say(JSON.stringify(results, null, 2));
if (results.some((r) => !r.ok)) process.exitCode = 1;
