// 1.7.6 妊娠增益（取代扩容）：慢积五种、耐痛、孕期光环；照料补偿、触发限制、光环隐私、v26 迁移。
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';

import * as state from '../scripts/state.js';
import { migrateCharacters } from '../scripts/state_migration.js';
import {
  applyToolCall, getAvailableNeedBoonKeys, getReproductivePain, listActiveSymptomBadges, setPregnancyBoon,
  setRoutineFetalEventsEnabled, setSymptomFlavor, syncNeedTotals,
} from '../scripts/tools.js';
import { getHaloTargets, getNeedSlowFactor, normalizePregnancyBoons } from '../scripts/pregnancy_boons.js';
import { recordIntimacySemen } from '../scripts/intimacy.js';
import { buildSymptomFlavorPayload } from '../scripts/symptom_flavor.js';
import * as tracker from '../scripts/tracker.js';
import { idealPlacentas } from './ideal_placentas.mjs';

setRoutineFetalEventsEnabled(false);
const REAL_RANDOM = Math.random;
afterEach(() => { Math.random = REAL_RANDOM; });

const DAY = 1440;
const fetus = (over = {}) => ({ embryoId: 1, fathers: '甲', race: '人类', gender: '女', embryoType: '胎生', weight: 1, tendencyAngle: 0, affinity: 0, ...over });

function one({ base = {}, pregnant = {}, metabolism = {}, ...profile } = {}) {
  const chat = state.createEmptyChatState();
  chat.narrativeDensity = 'immersive';
  chat.minutesPassed = 10 * DAY;
  chat.characters.A = {
    name: 'A', initialized: true,
    profile: {
      base: {
        stage: '孕中期', days: 0, isHere: true, age: 24, race: '人类', bodySize: 4, bustGain: 1.5, allocationBias: 0,
        vitality: 100, libido: 20, uterinePressure: 10, psyStress: 100, vitalityLevel: 4, psyStressLevel: 4,
        eggs: 0, sperms: [], fertilizationDays: 0, latestSexDays: -1, ...base,
      },
      bio: { birthDifficulty: 1, breedTolerance: 1, impregnationDifficulty: 1 },
      pregnant: { pregnantDays: 160, effectivePregnantDays: 160, fetusesCount: 1, fetalEnergyDrain: 0, nutritionBurst: {}, fetuses: [fetus()], ...pregnant },
      experience: {}, immune: {}, intimacy: {},
      metabolism: { excretion: 0, hunger: 0, sleep: 0, milk: 0, odor: 0, companionship: 0, ...metabolism },
      skills: [], talents: [], children: [], notify: {}, ...profile,
    },
  };
  idealPlacentas(chat.characters.A.profile.pregnant);
  syncNeedTotals(chat.characters.A.profile);
  return chat;
}
const P = (chat) => chat.characters.A.profile;
const pass = (chat, hours) => {
  const result = applyToolCall(chat, { name: 'bsPassedTime', arguments: { hour: hours } });
  assert.equal(result.applied, true, result.message);
};
const boon = (key, days = 5) => ({ need: { key, since: 10 * DAY, until: (10 + days) * DAY } });
const halo = (target = '甲', days = 5) => ({ halo: { since: 10 * DAY, until: (10 + days) * DAY, target } });
const near = (actual, expected, label = '', eps = 0.02) => assert.ok(Math.abs(actual - expected) < eps, `${label} ${actual} ≠ ${expected}`);
const never = () => { Math.random = () => 0.999; };
const always = () => { Math.random = () => 0; };

test('五种慢积：那一项随时间的累积 ×0.7，别项不变', () => {
  never();
  for (const key of ['sleep', 'odor', 'companionship', 'milk', 'flux']) {
    const run = (boons) => {
      const chat = one({ base: key === 'flux' ? { derivedType: '兽化' } : {}, pregnant: { boons }, metabolism: { flux: 1 } });
      const before = { ...P(chat).metabolism };
      pass(chat, 4);
      return Object.fromEntries(Object.entries(P(chat).metabolism).filter(([, v]) => typeof v === 'number').map(([k, v]) => [k, v - (before[k] || 0)]));
    };
    const plain = run(null);
    const slow = run(boon(key));
    assert.ok(plain[key] > 0, `${key} 会累积`);
    near(slow[key] / plain[key], 0.7, key);
    for (const other of ['sleep', 'odor', 'companionship', 'milk', 'urine', 'food'].filter((item) => item !== key)) near(slow[other] ?? 0, plain[other] ?? 0, `${key} 不影响 ${other}`);
  }
});

test('慢积与种族步调各自相乘', () => {
  never();
  const sleep = (race, boons) => {
    const chat = one({ base: { race }, pregnant: { boons } });
    pass(chat, 4);
    return P(chat).metabolism.sleep;
  };
  const human = sleep('人类', null);
  const snake = sleep('蛇人', null);
  assert.ok(Math.abs(human - snake) > 0.5, '两族步调不同');
  near(sleep('蛇人', boon('sleep')) / snake, 0.7);
});

test('增益途中到期：只有生效的那一段打折；跳过 12 小时以上与离场的照常生活也照算', () => {
  const chat = one({ pregnant: { boons: boon('sleep', 1) } });
  near(getNeedSlowFactor(P(chat), 'sleep', 10.5 * DAY, 11.5 * DAY), 0.85);
  near(getNeedSlowFactor(P(chat), 'sleep', 11 * DAY, 12 * DAY), 1);
  never();
  for (const isHere of [true, false]) {
    const odor = (boons) => {
      const next = one({ base: { isHere }, pregnant: { boons } });
      pass(next, 20);
      return P(next).metabolism.odor;
    };
    near(odor(boon('odor')) / odor(null), 0.7, `isHere=${isHere}`);
  }
});

test('只管随时间的累积：模型加的需求与连锁照原量', () => {
  const chat = one({ pregnant: { boons: boon('sleep') } });
  applyToolCall(chat, { name: 'bsAdjustMetabolism', arguments: { female: 'A', options: { sleep: 'significant_increase' }, reason: '熬夜' } });
  near(P(chat).metabolism.sleep, 60);
});

test('照料补偿：慢积那一项的加分 ÷0.7，其他项不补', () => {
  const gain = (boons, key) => {
    const chat = one({ pregnant: { boons }, metabolism: { [key]: 80 } });
    applyToolCall(chat, { name: 'bsAdjustMetabolism', arguments: { female: 'A', options: { [key]: 'severe_decrease' }, reason: '处理' } });
    return P(chat).pregnant.fetuses[0].health - 50;
  };
  const plain = gain(null, 'odor');
  assert.ok(plain > 0);
  near(gain(boon('odor'), 'odor') / plain, 1 / 0.7);
  near(gain(boon('sleep'), 'odor') / plain, 1);
});

test('耐痛：胎动与假宫缩 ×0.8，血脉排斥等其他来源不变', () => {
  const chat = one({ pregnant: { reproPainBoost: { level: 5, source: '假宫缩' } } });
  assert.deepEqual(getReproductivePain(P(chat)), { level: 5, source: '假宫缩' });
  P(chat).pregnant.boons = boon('pain');
  assert.deepEqual(getReproductivePain(P(chat)), { level: 4, source: '假宫缩' });
  P(chat).pregnant.reproPainBoost = { level: 5, source: '胎动' };
  assert.equal(getReproductivePain(P(chat)).level, 4);
  P(chat).pregnant.reproPainBoost = { level: 5, source: '别的' };
  assert.equal(getReproductivePain(P(chat)).level, 5);
});

test('触发：照顾得好才掷，持续 3～5 天；疏忽、有需求在爆、产程、离场都不给', () => {
  always();
  const roll = (options, hours = 24) => {
    const chat = one(options);
    // 阻塞与快积会占掉项目，这里只看增益
    pass(chat, hours);
    return P(chat).pregnant.boons?.need || null;
  };
  const got = roll({ pregnant: { prenatalCare: 'attentive' } });
  assert.ok(got, '用心养胎会获得');
  near((got.until - got.since) / DAY, 3);
  assert.equal(roll({ pregnant: { prenatalCare: 'neglect' } }), null);
  assert.equal(roll({}), null, '还没察觉、也没有逐项照料');
  assert.equal(roll({ pregnant: { prenatalCare: 'attentive' }, base: { isHere: false } }), null);
  for (const stage of ['胚前期', '第一产程', '产后恢复']) assert.equal(roll({ base: { stage }, pregnant: { prenatalCare: 'attentive', ...(stage === '胚前期' ? { effectivePregnantDays: 20, pregnantDays: 20 } : {}), ...(stage === '产后恢复' ? { fetuses: [] } : {}) } }, 24), null, stage);
  // 逐项照料：一天内把「高」处理到「无」就算
  const cared = one({ metabolism: { odor: 80 } });
  applyToolCall(cared, { name: 'bsAdjustMetabolism', arguments: { female: 'A', options: { odor: 'severe_decrease' }, reason: '洗澡' } });
  assert.equal(P(cared).pregnant.boonCare.good, 1);
  pass(cared, 24);
  assert.ok(P(cared).pregnant.boons?.need);
  assert.equal(P(cared).pregnant.boonCare, undefined, '掷完就清');
});

test('照顾不好、到期、离开妊娠期就结束', () => {
  never();
  const left = (options, hours = 1) => { const chat = one(options); pass(chat, hours); return P(chat).pregnant.boons; };
  assert.ok(left({ pregnant: { boons: boon('sleep') } }));
  assert.equal(left({ pregnant: { boons: boon('sleep') }, metabolism: { companionship: 140 } }), null, '有需求在爆');
  assert.equal(left({ pregnant: { boons: boon('sleep'), prenatalCare: 'abusive' } }), null);
  assert.equal(left({ pregnant: { boons: { need: { key: 'sleep', since: 0, until: 10 * DAY + 30 } } } }), null, '到期');
  assert.equal(left({ base: { stage: '第一产程' }, pregnant: { boons: boon('sleep') } }), null);
  assert.ok(left({ pregnant: { boons: { ...boon('sleep'), ...halo() }, fetuses: [fetus({ selectedFather: '甲' })] }, metabolism: { companionship: 140 } })?.halo, '照顾不好只影响需求／痛感');
});

test('可抽的项目：抵免、产乳体质、没有衍生、感觉不到胎动的都不抽；尿便饿渴不在内', () => {
  assert.deepEqual(getAvailableNeedBoonKeys(P(one())), ['sleep', 'odor', 'companionship', 'milk', 'pain']);
  assert.ok(!getAvailableNeedBoonKeys(P(one({ immune: { lactating: true } }))).includes('milk'));
  assert.deepEqual(getAvailableNeedBoonKeys(P(one({ immune: { metabolism: true } }))), ['pain']);
  assert.ok(getAvailableNeedBoonKeys(P(one({ base: { derivedType: '兽化' } }))).includes('flux'));
  assert.ok(!getAvailableNeedBoonKeys(P(one({ pregnant: { effectivePregnantDays: 50 }, base: { stage: '孕早期' } }))).includes('pain'));
  assert.deepEqual(getAvailableNeedBoonKeys(P(one({ base: { stage: '产后恢复' } }))), []);
});

test('慢积与阻塞、快积不落在同一项：每日重掷、调试设定、载入都守住', () => {
  for (let i = 0; i < 60; i += 1) {
    const chat = one({ base: { stage: '孕晚期', derivedType: '兽化' }, pregnant: { effectivePregnantDays: 230, pregnantDays: 230, prenatalCare: 'devoted', boons: i % 2 ? boon('flux') : null } });
    pass(chat, 24);
    const { blockage, acceleration, boons } = P(chat).pregnant;
    const key = boons?.need?.key;
    for (const symptom of [blockage?.key, acceleration?.key].filter(Boolean)) {
      assert.notEqual(symptom, key);
      if (key === 'flux') assert.ok(!symptom.startsWith('flux'), symptom);
    }
  }
  const chat = one({ pregnant: { blockage: { key: 'sleep', severity: 0.3 } } });
  assert.equal(setPregnancyBoon(P(chat), 'need', 'sleep', chat.minutesPassed), true);
  assert.equal(P(chat).pregnant.blockage, null);
  assert.equal(setPregnancyBoon(P(chat), 'need', 'urine', chat.minutesPassed), false);
  assert.equal(setPregnancyBoon(P(chat), 'need', ''), true);
  assert.equal(P(chat).pregnant.boons, null);
});

test('光环对象：认定优先；没认定时要知道怀孕、只有一个交合对象、且他就是生父', () => {
  const targets = ({ fetuses = [fetus()], intimacy = { 甲: { count: 1, effective: 1 } }, belief = 'convinced', experience = {} }) => (
    getHaloTargets(P(one({ pregnant: { fetuses }, belief: { pregnancyBelief: belief }, intimacy, experience }))));
  assert.deepEqual(targets({ fetuses: [fetus({ selectedFather: '乙' })] }), ['乙'], '认定与真相不符也照认定');
  assert.deepEqual(targets({}), ['甲']);
  assert.deepEqual(targets({ belief: 'suspected' }), [], '只是怀疑还不算知道');
  assert.deepEqual(targets({ intimacy: { 甲: { count: 1 }, 乙: { count: 1 } } }), []);
  assert.deepEqual(targets({ intimacy: { 乙: { count: 1 } } }), [], '唯一的对象不是生父');
  assert.deepEqual(targets({ intimacy: {} }), []);
  assert.deepEqual(targets({ experience: { virginity: '前男友' } }), []);
  assert.deepEqual(targets({ fetuses: [fetus({ fathers: '甲 × 乙' })] }), []);
  assert.deepEqual(targets({ fetuses: [fetus({ selectedFather: null, paternityClaims: [{ time: '一日', content: '她说不知道是谁的' }] })] }), []);
  assert.deepEqual(targets({ fetuses: [fetus({ selectedFather: '甲' }), fetus({ embryoId: 2, selectedFather: '乙' })] }), ['甲', '乙'], '各胎分开认定');
  assert.deepEqual(targets({ fetuses: [fetus({ selectedFather: '甲' }), fetus({ embryoId: 2, conceivedAtDays: 30, selectedFather: '乙' })] }), ['甲'], '还没揭晓的异期胎不看');
});

test('光环由对方陪伴触发：同在一处满一小时或当天交合；不相干的人、没人陪不触发；与需求增益并存', () => {
  always();
  const roll = ({ company = null, ...options }) => {
    const chat = one({ pregnant: { fetuses: [fetus({ selectedFather: '甲' })], prenatalCare: 'attentive' }, ...options });
    chat.sires = company ? { [company]: { name: company, isHere: true } } : {};
    pass(chat, 24);
    return P(chat).pregnant.boons;
  };
  const both = roll({ company: '甲' });
  assert.equal(both.halo.target, '甲');
  assert.ok(both.need, '需求／痛感与光环各一项');
  assert.equal(roll({ company: '乙' }).halo, undefined);
  assert.equal(roll({}).halo, undefined);
  assert.ok(roll({ intimacy: { 甲: { count: 1, effective: 1, lastMinutes: 10 * DAY, lastInsertMinutes: 10 * DAY } } }).halo);
});

test('光环效果：与认定的父亲交合契合累积 ×1.25，别人照旧；改认别人就失效', () => {
  const insert = (male, options = {}) => {
    const chat = one({ pregnant: { fetuses: [fetus({ selectedFather: '甲' })], boons: halo(), ...options } });
    const result = applyToolCall(chat, { name: 'bsAddSperm', arguments: { female: 'A', male, race: '人类', action: 'insert', amount: 0, hasCondom: false } });
    assert.equal(result.applied, true, result.message);
    assert.doesNotMatch(result.message, /光环|1\.25/);
    return P(chat).intimacy[male].effective;
  };
  const plain = insert('甲', { boons: null });
  near(insert('甲') / plain, 1.25);
  near(insert('乙') / plain, 1);
  near(insert('甲', { fetuses: [fetus({ selectedFather: '乙' })] }) / plain, 1);
  const semen = (gainFactor, quality) => recordIntimacySemen({ intimacy: { 甲: { effective: 1, sessionGain: 1, lastMinutes: 0 } } }, '甲', { quality, gainFactor });
  near(semen(1.25, 4), 0.625);
  near(semen(1.25, 0.25), -0.5, '扣分不放大');
});

// 胎儿的 fathers 栏位本来就送模型（既有行为），这里先拿掉，只看增益有没有多透露什么
test('隐私：提示词、命名请求、徽章里的增益不带光环对象', () => {
  const withoutFathers = (text) => text.replaceAll('"fathers":"隐名男子"', '');
  const chat = one({ pregnant: { boons: halo('隐名男子'), boonCare: { company: { 隐名男子: 60 } }, prenatalCare: 'normal', fetuses: [fetus({ fathers: '隐名男子' })] } });
  const ctx = { chatId: 'boon', chat: [], name1: 'User', extensionSettings: {}, characters: [], getCurrentChatId() { return 'boon'; }, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  settings.chatStates = settings.chatStates || {};
  const live = state.getChatState(ctx, settings);
  live.characters = chat.characters;
  live.minutesPassed = chat.minutesPassed;
  live.initialized = true;
  const main = tracker.buildMainFlowPrompt(ctx, settings);
  assert.match(main, /孕期光环：和心里那个人/);
  assert.doesNotMatch(withoutFathers(main), /隐名男子|boons|boonCare/);
  const flavor = JSON.stringify(buildSymptomFlavorPayload('A', P(chat)));
  assert.match(flavor, /boon:halo/);
  assert.doesNotMatch(flavor, /隐名男子/);
  assert.doesNotMatch(JSON.stringify(listActiveSymptomBadges(P(chat))), /隐名男子/);
  const payload = JSON.stringify(tracker.buildTrackerPayload(ctx, settings));
  assert.match(payload, /孕期光环/);
  assert.doesNotMatch(withoutFathers(payload), /隐名男子|"boons"|boonCare/);
});

test('增益也走症状风味，扩容的编号不再收', () => {
  const profile = P(one());
  assert.equal(setSymptomFlavor(profile, 'boon:sleep', '天没亮就想出门跑一圈'), true);
  assert.equal(setSymptomFlavor(profile, 'somatic:gasBloat', '肚里像养了一窝风'), true);
  assert.equal(setSymptomFlavor(profile, 'expansion:sleep', '旧的'), false);
});

const legacyCharacter = () => ({
  name: 'A',
  profile: {
    base: { stage: '孕中期', race: '人类', bodyCueSnapshot: { symptoms: ['expansion:stool'], symptomsSeen: ['expansion:stool', 'expansion:milk', 'blockage:food'] }, bodyCueHeld: { parts: [], ids: ['expansion:sleep'] } },
    pregnant: { fetuses: [fetus()], expansion: { key: 'stool', severity: 1 } },
    metabolism: { excretion: 190, excretionCap: 200, excretionSynced: 190, stool: 190, urine: 20, hunger: 30, food: 30, thirst: 10, sleep: 170, milk: 10, odor: 0, companionship: 0, flux: -180 },
    symptomFlavors: { 'expansion:stool': '像养了一窝风', 'expansion:milk': '涨得更多', 'expansion:sleep': '精神抖擞', 'pms:cravings': '找辣条' },
    children: [],
  },
});

test('v25 → v26：清掉 expansion、需求夹回 150、风味与导演记号换编号；再跑一次不变', () => {
  const characters = { A: legacyCharacter() };
  migrateCharacters(characters, 25);
  const { pregnant, metabolism, symptomFlavors, base } = characters.A.profile;
  assert.equal('expansion' in pregnant, false);
  assert.equal(pregnant.boons, null);
  assert.deepEqual([metabolism.stool, metabolism.excretion, metabolism.excretionCap, metabolism.sleep, metabolism.flux, metabolism.urine], [150, 150, 150, 150, -150, 20]);
  assert.deepEqual(symptomFlavors, { 'somatic:gasBloat': '像养了一窝风', 'boon:sleep': '精神抖擞', 'pms:cravings': '找辣条' });
  assert.deepEqual(base.bodyCueSnapshot.symptomsSeen, ['somatic:gasBloat', 'blockage:food']);
  assert.deepEqual(base.bodyCueHeld.ids, ['boon:sleep']);
  syncNeedTotals(characters.A.profile);
  assert.deepEqual([metabolism.stool, metabolism.urine], [150, 20], '两池各自保留');
  const once = structuredClone(characters);
  migrateCharacters(characters, 25);
  assert.deepEqual(characters, once);
});

test('整份存档升版：本体、楼层快照与停用的身体档都没有 expansion', () => {
  const ctx = { chatId: 'boon-mig', chat: [], name1: 'User', extensionSettings: {}, characters: [], getCurrentChatId() { return 'boon-mig'; }, saveSettingsDebounced() {} };
  const settings = state.getSettings(ctx);
  const chat = state.getChatState(ctx, settings);
  chat.initialized = true;
  chat.characters = { A: { ...structuredClone(P(one()) && one().characters.A) } };
  Object.assign(chat.characters.A.profile.pregnant, { expansion: { key: 'sleep', severity: 1 } });
  Object.assign(chat.characters.A.profile.metabolism, { sleep: 180 });
  chat.dormant = { characters: { B: legacyCharacter() }, sires: {} };
  ctx.chat = [{ mes: '一', is_user: false }];
  state.recordChatStateSnapshot(ctx, chat, { reason: 'test' });
  const raw = JSON.stringify(chat.snapshots);
  assert.ok(raw.length > 2, '有快照');
  chat.schemaVersion = 25;
  const [key] = Object.keys(settings.chatStates).filter((item) => settings.chatStates[item] === chat);
  assert.ok(key);
  const reloaded = { ...ctx, extensionSettings: JSON.parse(JSON.stringify(ctx.extensionSettings)) };
  const loadedSettings = state.getSettings(reloaded);
  const next = state.getChatState(reloaded, loadedSettings);
  assert.equal(next.schemaVersion, 27);
  assert.doesNotMatch(JSON.stringify(next), /"expansion"/);
  assert.ok(next.characters.A.profile.metabolism.sleep <= 150);
  assert.doesNotMatch(JSON.stringify(next.snapshots), /"sleep":180/);
});

test('载入时不合法的增益会丢掉', () => {
  assert.equal(normalizePregnancyBoons({ need: { key: 'urine', since: 0, until: 5 } }), null);
  assert.equal(normalizePregnancyBoons({ halo: { since: 0, until: 5 } }), null);
  assert.deepEqual(normalizePregnancyBoons({ need: { key: 'pain', since: 0, until: 5, x: 1 } }), { need: { key: 'pain', since: 0, until: 5 } });
});

// 审查重现的四个案例（plan/V176_BOON_REVIEW.test.mjs）
test('引產後立即延產不得復活增益與照料分數',()=>{
  const c=one({base:{stage:'延产期'},pregnant:{pregnantDays:300,effectivePregnantDays:300,extensionUntilDays:320,boons:boon('sleep'),boonCare:{good:1}}});
  for(const action of ['induce','extend']) assert.ok(applyToolCall(c,{name:'bsExtendPregnancy',arguments:{female:'A',action}}).applied);
  assert.equal(getNeedSlowFactor(P(c),'sleep'),1);
  assert.ok(!P(c).pregnant.boonCare);
});
for(const stage of ['延产期','孕中期']) test(stage+' 每日抽取與快轉一致',()=>{
  always();
  function run(steps){
    const c=one({base:{stage},bio:{gestationModifierMultiplier:stage==='延产期'?1:0},pregnant:{prenatalCare:'attentive',...(stage==='延产期'?{pregnantDays:300,effectivePregnantDays:300,extensionUntilDays:320}:{}),fetuses:[fetus({selectedFather:'甲'})]}});
    c.sires={甲:{name:'甲',isHere:true}};
    for(const h of steps)pass(c,h);
    return P(c).pregnant.boons;
  }
  const daily=run([24,24,24]);
  assert.ok(daily?.need && daily.halo);
  assert.deepEqual(run([72]),daily);
});
test('不良紀錄成立後不應再享有下一段六小時慢積',()=>{
  never();
  function run(boons){
    const c=one({pregnant:{boons},metabolism:{odor:95}});
    assert.ok(applyToolCall(c,{name:'bsAdjustMetabolism',arguments:{female:'A',options:{odor:'severe_increase'},reason:'測試'}}).applied);
    assert.ok(P(c).pregnant.boonCare.bad);
    pass(c,6);
    return P(c).metabolism.sleep;
  }
  near(run(boon('sleep')),run(null));
});

test('处置撑爆当场结束需求增益，光环留着；冻结多年的快转仍有逐日结算',()=>{
  never();
  const c=one({pregnant:{boons:{...boon('sleep'),...halo()},fetuses:[fetus({selectedFather:'甲'})]},metabolism:{odor:95}});
  assert.ok(applyToolCall(c,{name:'bsAdjustMetabolism',arguments:{female:'A',options:{odor:'severe_increase'},reason:'測試'}}).applied);
  assert.equal(P(c).pregnant.boons.need,undefined);
  assert.ok(P(c).pregnant.boons.halo);
  always();
  const f=one({bio:{gestationModifierMultiplier:0},pregnant:{prenatalCare:'attentive'}});
  pass(f,24*365);
  assert.ok(P(f).pregnant.boons?.need);
  assert.equal(P(f).pregnant.effectivePregnantDays,160);
});

// ---- 第二轮覆核重现 ----
const advance=(chat,minute)=>{
  const r=applyToolCall(chat,{name:'bsPassedTime',arguments:{minute}});
  assert.equal(r.applied,true,r.message);
};
const endAt=(minute)=>({since:7*DAY+minute,until:10*DAY+minute});
for(const key of ['odor','sleep']) test('慢積第30分鐘到期，拆段應一致 '+key,()=>{
  never();
  const run=(steps)=>{
    const c=one({pregnant:{boons:{need:{key,...endAt(30)}}}});
    for(const m of steps)advance(c,m);
    return P(c).metabolism[key];
  };
  near(run([30,30]),run([60]),key);
});
test('光環日末前15分鐘到期，不因推進切段而改變抽取資格',()=>{
  always();
  const run=(steps)=>{
    const c=one({pregnant:{prenatalCare:'attentive',fetuses:[fetus({selectedFather:'甲'})],boons:{halo:{target:'甲',...endAt(1425)}}}});
    c.sires={甲:{name:'甲',isHere:true}};
    for(const minute of steps)advance(c,minute);
    return Boolean(P(c).pregnant.boons?.halo);
  };
  assert.equal(run([1440]),run([1410,15,15]));
});
test('改認後即時移除無效光環徽章',()=>{
  const c=one({pregnant:{fetuses:[fetus({selectedFather:'甲'})],boons:halo()}});
  const r=applyToolCall(c,{name:'bsRecordExperience',arguments:{female:'A',action:'claim',time:'今日',content:'改認',fetusIndex:0,selectedFather:'乙'}});
  assert.ok(r.applied);
  assert.deepEqual(getHaloTargets(P(c)),['乙']);
  assert.ok(!listActiveSymptomBadges(P(c)).some(b=>b.id==='boon:halo'));
});
test('產乳體質啟用後首段不再慢積',()=>{
  never();
  const run=(active)=>{
    const c=one({pregnant:{boons:active?boon('milk'):null}});
    P(c).immune.lactating=true;
    assert.ok(!getAvailableNeedBoonKeys(P(c)).includes('milk'));
    pass(c,2);
    return P(c).metabolism.milk;
  };
  near(run(true),run(false),'milk');
});
test('胚前期不可手動加入慢積',()=>{
  const c=one({base:{stage:'胚前期'},pregnant:{pregnantDays:20,effectivePregnantDays:20}});
  assert.equal(setPregnancyBoon(P(c),'need','odor',c.minutesPassed),false);
});
test('已有過期資料的v26載入時不顯示失效徽章',()=>{
  const ctx={chatId:'boon-review',chat:[],name1:'User',extensionSettings:{},characters:[],getCurrentChatId(){return 'boon-review'},saveSettings(){},saveSettingsDebounced(){}};
  const c=state.getChatState(ctx,state.getSettings(ctx));
  c.initialized=true;
  c.minutesPassed=10*DAY;
  c.characters=one({pregnant:{boons:{need:{key:'odor',...endAt(-1)},halo:{target:'甲',...endAt(-1)}},fetuses:[fetus({selectedFather:'甲'})]}}).characters;
  const reload={...ctx,extensionSettings:JSON.parse(JSON.stringify(ctx.extensionSettings))};
  const next=state.getChatState(reload,state.getSettings(reload));
  assert.equal(next.minutesPassed,10*DAY);
  assert.deepEqual(listActiveSymptomBadges(P(next)).filter(b=>b.id.startsWith('boon:')).map(b=>b.id),[]);
});

// ---- 第三轮覆核重现 ----
const claimed=()=>one({pregnant:{fetuses:[fetus({selectedFather:'甲'})]}});
const here=chat=>{chat.sires={甲:{name:'甲',isHere:true}};};
test('明確 unaware 與未察覺一樣不得依真實父方推定光環',()=>{
  always();
  const c=one({intimacy:{甲:{count:1,effective:1}}});
  here(c);
  assert.deepEqual(getHaloTargets(P(c)),[]);
  const r=applyToolCall(c,{name:'bsRecordExperience',arguments:{female:'A',action:'cognition',time:'今日',method:'guess',content:'她認為自己沒有懷孕',prenatalCare:'unaware'}});
  assert.equal(r.applied,true);
  assert.equal(P(c).belief.pregnancyBelief,'unaware');
  assert.equal(P(c).pregnant.prenatalCare,undefined);
  pass(c,24);
  assert.equal(P(c).pregnant.boons?.halo?.target,undefined);
});
test('跨日各陪伴30分鐘不能併成同一天的60分鐘',()=>{
  always();
  function run(steps){
    const c=claimed();
    advance(c,1410);here(c);
    for(const m of steps)advance(c,m);
    return [P(c).pregnant.boons?.halo?.target,P(c).pregnant.boonCare?.company?.甲];
  }
  assert.deepEqual(run([30,30]),[undefined,30]);
  assert.deepEqual(run([60]),[undefined,30]);
});
test('調試需求增益不抹去光環已累積的陪伴',()=>{
  always();
  const c=claimed();here(c);pass(c,1);
  assert.equal(P(c).pregnant.boonCare.company.甲,60);
  c.sires.甲.isHere=false;
  assert.ok(setPregnancyBoon(P(c),'need','sleep',c.minutesPassed));
  pass(c,23);
  assert.equal(P(c).pregnant.boons?.halo?.target,'甲');
});
test('調試光環不抹去需求增益的照料分數',()=>{
  always();
  const c=claimed();P(c).metabolism.odor=80;
  assert.ok(applyToolCall(c,{name:'bsAdjustMetabolism',arguments:{female:'A',options:{odor:'severe_decrease'},reason:'洗澡'}}).applied);
  assert.equal(P(c).pregnant.boonCare.good,1);
  assert.ok(setPregnancyBoon(P(c),'halo','halo',c.minutesPassed));
  assert.equal(P(c).pregnant.boonCare?.good,1);
});
test('多胎不同認定，僅第二人陪伴時光環歸第二人',()=>{
  always();
  const c=one({pregnant:{fetusesCount:2,fetuses:[fetus({selectedFather:'甲'}),fetus({embryoId:2,selectedFather:'乙'})]}});
  c.sires={乙:{name:'乙',isHere:true}};pass(c,24);
  assert.equal(P(c).pregnant.boons.halo.target,'乙');
});
test('同次處理兩項，只補慢積項的營養分，實際照料分仍為2',()=>{
  const get=(active)=>{
    const c=one({metabolism:{odor:80,companionship:80},pregnant:{boons:active?boon('odor'):null}});
    const r=applyToolCall(c,{name:'bsAdjustMetabolism',arguments:{female:'A',options:{odor:'severe_decrease',companionship:'severe_decrease'},reason:'清潔與陪伴'}});
    assert.ok(r.applied);assert.equal(P(c).pregnant.boonCare.good,2);
    return P(c).pregnant.fetuses[0].health-50;
  };
  near(get(true)/get(false),(1+1/0.7)/2);
});
test('遷移保留既有新風味，舊提示去重，重跑不變',()=>{
  const c=one({symptomFlavorCarryover:{'boon:sleep':'新','expansion:sleep':'舊'},base:{bodyCueHeld:{ids:['boon:sleep','expansion:sleep','expansion:milk']}}});
  migrateCharacters(c.characters,25);
  assert.deepEqual(P(c).symptomFlavorCarryover,{'boon:sleep':'新'});
  assert.deepEqual(P(c).base.bodyCueHeld.ids,['boon:sleep']);
  const before=structuredClone(c.characters);migrateCharacters(c.characters,25);
  assert.deepEqual(structuredClone(c.characters),before);
});
