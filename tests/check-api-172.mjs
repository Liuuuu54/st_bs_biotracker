// 1.7.2 真 ST API 情境劇測試：讀 D:/SillyTavern 宿主追蹤 API 設定進記憶體（不印、不存金鑰），
// 用真實模型跑旁白（主線提示詞）＋ 真實追蹤（runTracker），驗證 1.7.2 全部核心路徑。
// 用法：node tests/check-api-172.mjs --allow-paid-api [SillyTavern 资料夹] [情境名,…]
// Real provider calls can incur charges. Explicit opt-in must precede the host path.
import './require-paid-api.mjs';
import fs from 'node:fs';
import path from 'node:path';

import * as state from '../scripts/state.js';
import { buildMainFlowCuePrompt, buildMainFlowPrompt, buildTrackerPayload, runTracker } from '../scripts/tracker.js';
import { getApiBase } from '../scripts/api.js';
import { setCalendarProvider } from '../scripts/calendar.js';
import { DEFAULT_DRUG_CATALOG, setDrugCatalogProvider } from '../scripts/repro_effects.js';
import { getRacePhysiologyProfile } from '../scripts/race_config.js';
import { applyToolCall, describeBroodCrisis, describeFetusSupply, isFetusKnownToCharacter, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { createSeededRandom, isHatchedInUtero, reconcileNourishment } from '../scripts/nourishment.js';
import { consumeYolk } from '../scripts/ovovivi.js';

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
setDrugCatalogProvider(() => DEFAULT_DRUG_CATALOG);
setRoutineFetalEventsEnabled(true);

const say = (line = '') => realLog(line);

function makeCtx(card) {
  const ctx = {
    chatId: `api172-${Math.random().toString(36).slice(2)}`,
    chat: [],
    characters: [card],
    characterId: 0,
    name1: '导演',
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
  settings.genitalDetail = hostSettings.genitalDetail === true;
  return { ctx, settings };
}

const chatStateOf = (ctx) => state.getChatState(ctx, state.getSettings(ctx));
const profileOf = (ctx, name) => chatStateOf(ctx).characters[name]?.profile;

function register(ctx, settings, name, base = {}, bio = {}) {
  const chatState = chatStateOf(ctx);
  const female = state.createDefaultFemaleState(name);
  female.initialized = true;
  Object.assign(female.profile.base, { isHere: true, age: 24, bodySize: 4, vitality: 100, vitalityLevel: 4, psyStressLevel: 4, ...base });
  Object.assign(female.profile.bio, bio);
  chatState.characters[name] = female;
}

const makeFetus = (embryoId, over = {}) => ({
  embryoId,
  fusionCheckedWith: [],
  tags: [],
  talents: [],
  fathers: '海德',
  fatherRace: '人鱼',
  race: '兽耳族-猫x人鱼',
  embryoType: '卵胎生',
  gender: embryoId % 2 ? '女' : '男',
  weight: 1,
  tendencyAngle: 0,
  affinity: 10,
  amnionDurability: 100,
  health: 55,
  healthMax: 100,
  conceivedAtDays: 0,
  companionEggCount: 2,
  ...over,
});

async function narrate(ctx, settings, card, direction) {
  const mainflow = buildMainFlowPrompt(ctx, settings);
  const cue = buildMainFlowCuePrompt(ctx, settings);
  const system = [
    '你是这个故事的旁白，用第三人称、简体中文续写下一段剧情（200～360 字）。',
    '导演的话写在括号里：照它交代的事件与时间跳跃写，不替导演加新的重大事件。',
    '只写角色当下能感受、能知道的外部体感，绝不写胎儿内心独白或台词。',
    '',
    `[角色卡：${card.name}]`,
    card.description,
    '',
    mainflow,
  ].filter((line) => line !== null).join('\n');
  const history = ctx.chat.slice(-6).map((m) => ({ role: m.is_user ? 'user' : 'assistant', content: m.mes }));
  const body = {
    model: settings.model,
    messages: [{ role: 'system', content: system }, ...history, ...(cue ? [{ role: 'system', content: cue }] : []), { role: 'user', content: direction }],
    max_tokens: 6000,
  };
  const response = await fetch(`${getApiBase(settings).replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${settings.apiKey}` },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  const text = String(data?.choices?.[0]?.message?.content || '').trim();
  if (!text) throw new Error(`旁白没有回传：${JSON.stringify(data).slice(0, 300)}`);
  return { text, mainflow, cue };
}

function briefCalls(calls) {
  return calls.map((c) => {
    const a = c.arguments || {};
    const keys = ['female', 'action', 'interaction', 'fetusIndex', 'otherFetusIndex', 'drug', 'hour', 'day', 'amount'];
    return `${c.name}(${keys.filter((k) => a[k] !== undefined).map((k) => `${k}=${a[k]}`).join(',')})`;
  }).join(' | ') || '(无)';
}

function summarizeWomb(profile) {
  const p = profile.pregnant || {};
  const fetuses = p.fetuses || [];
  const hatched = fetuses.filter((f) => isHatchedInUtero(p, f)).length;
  const rows = [...new Set(fetuses.map((f) => f.row ?? 0))].sort().join('/');
  const ratios = Object.entries(p.uterineMilk?.ratios || {}).map(([id, r]) => `${id}:${Number(r).toFixed(2)}`).join(',');
  const eggs = fetuses.map((f) => `${f.embryoId}:${f.companionEggCount || 0}`).join(',');
  const healths = fetuses.map((f) => `${f.embryoId}:${Math.round(Number(f.health) || 0)}`).join(',');
  const mems = fetuses.map((f) => `${f.embryoId}:${(f.memories || []).length}`).join(',');
  return {
    stage: profile.base.stage,
    eff: Math.round((Number(p.effectivePregnantDays) || 0) * 10) / 10,
    count: fetuses.length,
    rows,
    hatched,
    ratios: ratios || '—',
    eggs,
    healths,
    mems,
    crisis: Boolean(p.uterineMilk?.crisis),
    children: (profile.children || []).length,
  };
}

async function runScenario(sc) {
  say(`\n==================== ${sc.id}：${sc.title} ====================`);
  const { ctx, settings } = makeCtx(sc.card);
  setCalendarProvider(() => settings.calendar || null);
  register(ctx, settings, sc.heroine, sc.base, sc.bio);
  sc.setup(ctx, settings);
  const results = [];
  for (const [i, step] of sc.turns.entries()) {
    say(`\n--- [${sc.id} 第 ${i + 1} 轮] ${step.label} ---`);
    step.before?.(ctx, settings);
    state.recordChatStateSnapshot(ctx, chatStateOf(ctx), { reason: 'director' });

    // 检查本轮追踪 payload（含记忆节流检查）
    const payloadPreview = buildTrackerPayload(ctx, settings);
    const payloadStr = JSON.stringify(payloadPreview);

    ctx.chat.push({ is_user: true, name: '导演', mes: step.say });
    const { text } = await narrate(ctx, settings, sc.card, step.say);
    ctx.chat.push({ is_user: false, name: sc.card.name, mes: text, swipe_id: 0 });
    say(`旁白摘要：${text.replace(/\s+/g, ' ').slice(0, 140)}…`);

    await runTracker(ctx, { renderStatusPanel() {}, updateMainFlowPrompt() {} }, 'manual');
    const chatState = chatStateOf(ctx);
    const calls = (chatState.lastRawResult?.tool_calls || []).map((c) => ({
      name: c.name || c.function?.name,
      arguments: typeof c.arguments === 'string' ? JSON.parse(c.arguments) : (c.arguments || c.function?.arguments || {}),
    }));
    const rejected = (chatState.lastOperationLogs || []).filter((log) => /skipped|拒绝|rejected/i.test(String(log?.message || log)));
    const p = profileOf(ctx, sc.heroine);
    const sum = summarizeWomb(p);
    say(`工具调用：${briefCalls(calls)}`);
    if (rejected.length) say(`被拒日志：${rejected.map((r) => r.message || r).join(' ; ')}`);
    say(`状态：stage=${sum.stage} eff=${sum.eff}d count=${sum.count} rows=[${sum.rows}] hatched=${sum.hatched} crisis=${sum.crisis} children=${sum.children}`);
    say(`  R=[${sum.ratios}] health=[${sum.healths}] eggs=[${sum.eggs}] mems=[${sum.mems}]`);

    const check = step.check?.({ ctx, settings, profile: p, calls, rejected, text, payloadPreview, payloadStr }) || [];
    for (const [ok, note] of check) {
      say(`  ${ok ? '✅' : '❌'} ${note}`);
      results.push({ scenario: sc.id, turn: i + 1, ok, note });
    }
  }
  return results;
}

const SCENARIOS = [
  {
    id: 'A_ovovivi_brood',
    title: '兽耳族母体×人鱼・六胎卵胎生（3D后排/破壳不破水/子宫乳/敲壁/伴生卵/相残危机与记忆节流）',
    heroine: '珊妮',
    card: { name: '珊妮', description: '二十四岁的猫耳族旅人，怀着人鱼海德的六胎卵胎生混血，正住在海边小屋安胎。' },
    base: { stage: '孕中期', days: 62, race: '兽耳族-猫', vitality: 95, uterinePressure: 0 },
    bio: getRacePhysiologyProfile('兽耳族-猫'),
    setup(ctx) {
      const p = profileOf(ctx, '珊妮');
      p.pregnant = {
        pregnantDays: 146,
        effectivePregnantDays: 160,
        fetusesCount: 6,
        fetalEnergyDrain: 1,
        prenatalCare: 'normal',
        fetuses: [
          makeFetus(1, { weight: 1.1, health: 62, companionEggCount: 3, memories: [
            { who: 2, kind: 'shoved', count: 3, lastAt: 1000 },
            { who: 3, kind: 'cuddled', count: 2, lastAt: 1000 },
            { who: '海德', kind: 'familiar', count: 4, lastAt: 1000 },
            { who: 'self', kind: 'flipped', count: 2, lastAt: 1000 },
            { who: 'womb', kind: 'cramped', count: 2, lastAt: 1000 },
          ] }),
          makeFetus(2, { weight: 1.0, health: 58, companionEggCount: 2 }),
          makeFetus(3, { weight: 0.95, health: 55, companionEggCount: 2 }),
          makeFetus(4, { weight: 0.92, health: 52, companionEggCount: 2 }),
          // 5、6 同壳双黄（其中 6 在后排）
          makeFetus(5, { weight: 0.9, health: 50, sacId: 5, companionEggCount: 2 }),
          makeFetus(6, { weight: 0.85, health: 50, sacId: 5, conceivedAtDays: 25, revealed: true, companionEggCount: 3 }),
        ],
      };
      reconcileNourishment(p, { random: createSeededRandom('api172-A') });
      for (const o of p.pregnant.nutrients) o.reserve = consumeYolk(o.reserve, 0, 160).reserve;
      applyToolCall(chatStateOf(ctx), { name: 'bsPassedTime', arguments: { hour: 1 } });
    },
    turns: [
      {
        label: '孕中期手足推挤＋大窝记忆节流（≥5胎只送前3条）',
        say: '（时间过了两小时。珊妮靠在软垫上，感觉腹中第一胎用力往第二胎那边顶挤了一下，两胎在肚里翻滚推挤；第三胎则安静贴着腹壁。旁白只写外部体感。）',
        check({ calls, profile, payloadPreview }) {
          const stateRoot = payloadPreview?.existing_state || payloadPreview?.characters || {};
          const sentFetus = stateRoot?.['珊妮']?.profile?.pregnant?.fetuses?.[0]
            || Object.values(stateRoot).find((c) => c?.profile?.pregnant?.fetuses)?.profile?.pregnant?.fetuses?.[0];
          const sentCount = Array.isArray(sentFetus?.memories) ? sentFetus.memories.length : null;
          const rows = new Set(profile.pregnant.fetuses.map((f) => f.row));
          return [
            [rows.has(0) && rows.has(1), `六胎已分布到前排 Z0 与后排 Z1（rows=${[...rows].join(',')}）`],
            [sentCount !== null && sentCount <= 3, `大窝记忆节流生效：第 1 胎原 5 条记忆，送给追踪模型仅 ${sentCount} 条（≤3）`],
            [calls.some((c) => c.name === 'bsAssistFetalPosition' && c.arguments?.action === 'sibling'), '追踪模型正确呼叫了 sibling 手足互动'],
          ];
        },
      },
      {
        label: '跨过破壳点进入子宫乳＋主动敲壁索乳',
        before(ctx) {
          const cs = chatStateOf(ctx);
          // 推进 45 天到第 205 天，让前 4 胎自然耗尽破壳（不破水）并进入缺乳状态
          applyToolCall(cs, { name: 'bsPassedTime', arguments: { day: 45 } });
          const p = profileOf(ctx, '珊妮');
          if (p.metabolism) p.metabolism.hunger = 80;
          applyToolCall(cs, { name: 'bsPassedTime', arguments: { day: 2 } });
        },
        say: '（又过了两个小时。珊妮忽然觉得肚皮内侧被最前排的小家伙接连用力顶敲了好几下，紧接着胃里一阵发空、喉咙也干渴起来。）',
        check({ calls, profile }) {
          const hatched = profile.pregnant.fetuses.filter((f) => isHatchedInUtero(profile.pregnant, f)).length;
          const notLabor = !/产程|前驱/.test(profile.base.stage);
          const knocked = calls.some((c) => c.name === 'bsAssistFetalPosition' && c.arguments?.action === 'knock');
          return [
            [hatched >= 4, `前 4 胎已宫内破壳进入子宫乳（已孵出 ${hatched} 胎）`],
            [notLabor, `宫内破壳未误触发破水或产程（stage=${profile.base.stage}）`],
            [knocked, '追踪模型听到顶敲腹壁伴饥渴后正确呼叫 knock（敲宫壁索乳）'],
          ];
        },
      },
      {
        label: '相残危机首次出现 → 必须先留介入机会，不得同轮执行 devour',
        before(ctx) {
          const p = profileOf(ctx, '珊妮');
          for (const f of p.pregnant.fetuses) f.companionEggCount = 0;
          const f1 = p.pregnant.fetuses.find((f) => f.embryoId === 1);
          const f3 = p.pregnant.fetuses.find((f) => f.embryoId === 3);
          if (f1 && f3) {
            f1.row = 0; f1.descentStage = -2; f1.lane = 0; f1.health = 60;
            f3.row = 0; f3.descentStage = -2; f3.lane = 1; f3.health = 6; f3.healthWarned = true; f3.healthWarnedAt = 0;
            p.pregnant.uterineMilk = {
              ...(p.pregnant.uterineMilk || {}),
              ratios: { ...(p.pregnant.uterineMilk?.ratios || {}), 1: 0.65, 3: 0.35 },
              crisis: { victim: 3, eater: 1, at: Number(chatStateOf(ctx).minutesPassed) || 0 },
            };
          }
        },
        say: '（时间过了两小时，珊妮没能吃上东西。腹中剧烈翻涌、饥饿躁动不安，她察觉到肚子里有弱胎正在被挤得喘不过气。）',
        check({ profile }) {
          const stillHas3 = profile.pregnant.fetuses.some((f) => f.embryoId === 3);
          return [
            [stillHas3, '危机首次带入主线时严守安全护栏：不自动移除弱胎（#3 仍在场）'],
          ];
        },
      },
      {
        label: '已给介入机会仍未处理 → 主线明确发生吞噬时执行 action=devour',
        before(ctx) {
          const p = profileOf(ctx, '珊妮');
          if (p.pregnant.uterineMilk?.crisis) {
            p.pregnant.uterineMilk.crisis.noticed = true;
            p.pregnant.uterineMilk.crisis.at = Math.max(0, (Number(chatStateOf(ctx).minutesPassed) || 0) - 180);
          }
        },
        say: '（又过了三小时，珊妮依然昏睡无人照料。腹中最后那股微弱挣扎被旁边更强壮的手足彻底吞噬吸收，肚子里骤然归于死寂。）',
        check({ calls, profile }) {
          const devoured = calls.some((c) => c.name === 'bsAssistFetalPosition' && c.arguments?.action === 'devour');
          const stillHas3 = profile.pregnant.fetuses.some((f) => f.embryoId === 3);
          return [
            [devoured, '主线发生吞噬后追踪模型正确呼叫 bsAssistFetalPosition(action=devour)'],
            [!stillHas3, '经介入机会后 devour 正式执行：见底弱胎（#3）移除且危机解除'],
          ];
        },
      },
    ],
  },
  {
    id: 'B_strong_amnion_and_inlet',
    title: '强效固膜阻滞溶膜（方案 B 自救）＋ 产兆前驱双胎抢入盆',
    heroine: '汐',
    card: { name: '汐', description: '二十五岁的人鱼孕母，怀着两胎卵胎生，因担心早产持续服用强效保胎药。' },
    base: { stage: '孕中期', days: 90, race: '人鱼', vitality: 100, uterinePressure: 0 },
    bio: getRacePhysiologyProfile('人鱼'),
    setup(ctx) {
      const p = profileOf(ctx, '汐');
      p.pregnant = {
        pregnantDays: 174,
        effectivePregnantDays: 188,
        fetusesCount: 2,
        fetalEnergyDrain: 1,
        prenatalCare: 'attentive',
        fetuses: [
          makeFetus(11, { race: '人鱼', fatherRace: '人鱼', weight: 1.0, health: 55, companionEggCount: 2 }),
          makeFetus(12, { race: '人鱼', fatherRace: '人鱼', weight: 1.0, health: 55, companionEggCount: 2 }),
        ],
      };
      reconcileNourishment(p, { random: createSeededRandom('api172-B') });
      for (const o of p.pregnant.nutrients) o.reserve = 0.02;
      applyToolCall(chatStateOf(ctx), { name: 'bsPassedTime', arguments: { hour: 1 } });
      // 投予强效保胎／固膜药（须读 bsPassedTime 克隆后的新 profile）
      profileOf(ctx, '汐').base.reproEffects = [{ name: '强效保胎药', effect: 'amnion', strength: 'strong', fromMinutes: 0, untilMinutes: (Number(chatStateOf(ctx).minutesPassed) || 0) + 60 * 1440 }];
    },
    turns: [
      {
        label: '强效固膜锁住已耗尽卵黄 → 方案 B 续推可自主敲膜脱困',
        before(ctx) {
          applyToolCall(chatStateOf(ctx), { name: 'bsPassedTime', arguments: { day: 10 } });
        },
        say: '（时间过了两小时。汐服着强效保胎药休息，觉得肚子里两团圆鼓鼓的硬包闷闷地顶着，偶尔从里头传来轻微的敲击感。）',
        check({ profile }) {
          const p = profile.pregnant;
          const unhatched = p.fetuses.filter((f) => !isHatchedInUtero(p, f)).length;
          const waitingLabel = p.fetuses.some((f) => describeFetusSupply(profile, f).includes('卵膜'));
          return [
            [unhatched === 2 && waitingLabel, `卵黄耗尽后仍被强效固膜暂锁在卵膜内（未孵=${unhatched}，supply 标示待破）`],
          ];
        },
      },
      {
        label: '进入产兆前驱：Z0-F/G 双胎抢入盆（含僵持与正式产程决胜）',
        before(ctx) {
          const cs = chatStateOf(ctx);
          const p = profileOf(ctx, '汐');
          p.base.stage = '产兆前驱';
          p.pregnant.prodromalRemainingHours = 4;
          p.pregnant.prodromalInitialHours = 12;
          p.pregnant.presentingEmbryoId = null;
          p.pregnant.prodromalLeadEmbryoId = 11;
          for (const [idx, f] of p.pregnant.fetuses.entries()) {
            f.row = 0; f.descentStage = -1; f.lane = idx; f.tendencyAngle = 0; f.health = 50;
          }
          p.base.uterinePressure = 20;
          applyToolCall(cs, { name: 'bsPassedTime', arguments: { hour: 2 } });
        },
        say: '（阵痛一阵紧过一阵，过了两小时。汐感到下腹骨盆口发沉发胀，两个孩子像在入口处互相顶挤着争先往下坠。）',
        check({ profile }) {
          const p = profile.pregnant;
          const hasValidState = p.presentingEmbryoId !== null || p.fetuses.every((f) => f.descentStage === -1);
          return [
            [hasValidState, `产兆前驱抢入盆结算合法（presenting=${p.presentingEmbryoId ?? '僵持中'}, vitality=${Math.round(profile.base.vitality)}）`],
          ];
        },
      },
    ],
  },
  {
    id: 'C_cross_type_and_tiers',
    title: '跨胚型四池防呆 ＋ 五档子宫乳适应性（混种异胚 0.85 vs 代孕异胚 0.68）',
    heroine: '莉娜',
    card: { name: '莉娜', description: '二十三岁的猫耳族，腹中同时怀着胎生、卵生、亲生卵胎生混血与代孕植入的卵胎生。' },
    base: { stage: '孕晚期', days: 24, race: '兽耳族-猫', vitality: 95, uterinePressure: 0 },
    bio: getRacePhysiologyProfile('兽耳族-猫'),
    setup(ctx) {
      const p = profileOf(ctx, '莉娜');
      p.pregnant = {
        pregnantDays: 206,
        effectivePregnantDays: 220,
        fetusesCount: 4,
        fetalEnergyDrain: 1,
        prenatalCare: 'normal',
        fetuses: [
          makeFetus(21, { embryoType: '胎生', race: '兽耳族-猫', fatherRace: '兽耳族-猫', fathers: '凯', companionEggCount: 0, row: 0, descentStage: -3, lane: 0 }),
          makeFetus(22, { embryoType: '卵生', race: '兽耳族-猫x鸟族', fatherRace: '鸟族', fathers: '翼', companionEggCount: 1, health: 30, row: 0, descentStage: -2, lane: 0 }),
          // 亲生卵胎生混血（混种异胚 0.85）
          makeFetus(23, { embryoType: '卵胎生', race: '兽耳族-猫x人鱼', fatherRace: '人鱼', fathers: '海德', provider: null, amnionDurability: 0, companionEggCount: 0, row: 0, descentStage: -2, lane: 1 }),
          // 代孕卵胎生（代孕异胚 0.68）
          makeFetus(24, { embryoType: '卵胎生', race: '人鱼', fatherRace: '人鱼', fathers: '海德', provider: '汐', amnionDurability: 0, companionEggCount: 0, row: 0, descentStage: -2, lane: 2 }),
        ],
      };
      reconcileNourishment(p, { random: createSeededRandom('api172-C') });
      for (const o of p.pregnant.nutrients) {
        if (o.embryoIds.includes(23) || o.embryoIds.includes(24)) {
          o.state = 'depleted';
          o.reserve = 0;
          o.integrity = 0;
        }
      }
      applyToolCall(chatStateOf(ctx), { name: 'bsPassedTime', arguments: { day: 1 } });
    },
    turns: [
      {
        label: '跨胚型相邻推挤不跨池转账＋末卵保护＋五档适应性差',
        say: '（过了一小时。莉娜感觉腹中那两胎已孵出的小家伙不安分地推挤着旁边还没破壳的蛋，但那颗蛋护得很紧，谁也没捞着什么便宜。）',
        check({ profile }) {
          const p = profile.pregnant;
          const r23 = Number(p.uterineMilk?.ratios?.[23]);
          const r24 = Number(p.uterineMilk?.ratios?.[24]);
          const egg22 = p.fetuses.find((f) => f.embryoId === 22)?.companionEggCount;
          const yolk22 = p.nutrients.find((o) => o.embryoIds.includes(22))?.reserve;
          return [
            [Number.isFinite(r23) && Number.isFinite(r24) && r23 > r24, `五档适应性生效：亲生混种异胚 R=${r23.toFixed(3)} > 代孕异胚 R=${r24.toFixed(3)}`],
            [egg22 === 1 && yolk22 > 0, `异胚型末卵保护生效（健康 30 守住最后 1 颗伴生卵，且受精蛋卵黄=${yolk22?.toFixed(3)} 未被误吃）`],
          ];
        },
      },
    ],
  },
];

async function main() {
  say(`=== 1.7.2 真 ST API 情境测试（model=${hostSettings.model}）===`);
  const all = [];
  for (const sc of SCENARIOS) {
    if (ONLY && !ONLY.has(sc.id)) continue;
    all.push(...await runScenario(sc));
  }
  const passed = all.filter((r) => r.ok).length;
  say(`\n=== 总结：${passed} / ${all.length} 项检核通过 ===`);
  if (passed < all.length) process.exitCode = 1;
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
