import { DEFAULT_DRUG_CATALOG, setDrugCatalogProvider } from '../scripts/repro_effects.js';
import { applyRegistryChildInheritance, buildRegistrySourceChild, resolveRegistryChildSource } from '../scripts/registry.js';
import { getEggHatchMinute } from '../scripts/egg_incubation.js';
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { enablePooledConception } from '../scripts/pooled_reproduction.js';
import { planOrganSpan } from '../scripts/nourishment_span.js';
import { WOMB_CELLS, getFetusCell, getFetusRow } from '../scripts/womb_space.js';
import { SYMBIOTIC_YOLK_UNIT, getCoreWindowUsage } from '../scripts/symbiotic_core.js';
import { settleFetalHealthWeek } from '../scripts/fetal_health.js';
import { createEmptyChatState, recordChatStateSnapshot, restoreChatStateFromSnapshot } from '../scripts/state.js';
import { applyToolCall, updateNarrativeCues, getEggDetails, getFetusGrowthShape, getCoreActivity, getNourishmentSnapshot, getLaborSignal, getLaborObstruction, setRoutineFetalEventsEnabled } from '../scripts/tools.js';
import { getCervixBlockingOrgan, createSeededRandom, getOrganOfFetus, reconcileNourishment, releaseDeliveredFetuses, getThirdStageOrgans } from '../scripts/nourishment.js';

const random = Math.random;
afterEach(() => { Math.random = random; setRoutineFetalEventsEnabled(true); });
const profile = chat => chat.characters.A.profile;
const fetus = (chat, i) => profile(chat).pregnant.fetuses.find(f => f.embryoId === i);
const organ = (chat, i) => getOrganOfFetus(profile(chat).pregnant, fetus(chat, i));
function setup(types, day = 150) {
  Math.random = () => 0.99;
  setRoutineFetalEventsEnabled(false);
  const chat = createEmptyChatState();
  const fetuses = types.map((embryoType, i) => ({
    embryoId: i + 1, embryoType, weight: 1, health: 50, amnionDurability: 100, conceivedAtDays: 0,
    race: '人类', fathers: '父', fatherRace: '人类', gender: '女', tags: [], fusionCheckedWith: [], tendencyAngle: 0,
  }));
  chat.characters.A = { name: 'A', initialized: true, profile: {
    base: { race: '人类', stage: day >= 196 ? '孕晚期' : '孕中期', days: 0, age: 24, isHere: true,
      vitality: 100, vitalityLevel: 4, psyStress: 0, psyStressLevel: 4, uterinePressure: 0, eggs: 0, sperms: [] },
    // 1.7.5：固定妊娠识别码（孕液倾向与产后组织乱数靠它重播），两条独立建出的时间线才可逐项比对
    pregnant: { pregnantDays: day, effectivePregnantDays: day, fetusesCount: types.length, fetuses, prenatalCare: 'normal', pregnancyKey: 'n173' },
    bio: { gestationSpeciesSpeed: 1, breedTolerance: 1, birthDifficulty: 1 },
    belief: { pregnancyBelief: 'convinced' },
    experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {},
  } };
  reconcileNourishment(profile(chat));
  return chat;
}
function pass(chat, hour) {
  const result = applyToolCall(chat, { name: 'bsPassedTime', arguments: { hour } });
  assert.ok(result.applied, result.message);
}
function birth(chat) {
  const result = applyToolCall(chat, { name: 'bsChildbirth', arguments: { female: 'A', mode: 'surgical' } });
  assert.ok(result.applied, result.message);
}

test('五型同宫：跨孵出、储满和转型重新分配，快照不改存档', () => {
  const chat = setup(['胎生', '卵胎生', '卵生', '胎转卵生', '不定型']);
  const read = () => getNourishmentSnapshot(profile(chat));
  const previous = JSON.stringify(profile(chat));
  assert.equal(read().count, 4);
  assert.equal(JSON.stringify(profile(chat)), previous);
  Object.assign(organ(chat, 2), { state: 'depleted', reserve: 0 });
  assert.equal(read().count, 5);
  assert.equal(read().milkBudget, 0.5);
  Object.assign(fetus(chat, 4), { shellReserve: 0.9, shellFate: 'candidate' });
  organ(chat, 3).reserve = 0.99999;
  pass(chat, 12);
  assert.equal(organ(chat, 3).reserve, 1);
  assert.equal(organ(chat, 4).kind, 'yolk');
  assert.equal(fetus(chat, 4).shellReserve, undefined);
  assert.equal(read().count, 3);
  assert.ok(Math.abs(read().total - Math.sqrt(3)) < 1e-9);
  const pregnancy = profile(chat).pregnant;
  pregnancy.fetuses.reverse();
  pregnancy.nutrients.reverse();
  assert.equal(read().count, 3);
  assert.ok(Math.abs(read().total - Math.sqrt(3)) < 1e-9);
  releaseDeliveredFetuses(pregnancy, [fetus(chat, 1)]);
  pregnancy.fetuses = pregnancy.fetuses.filter(f => f.embryoId !== 1);
  pregnancy.fetusesCount = pregnancy.fetuses.length;
  assert.equal(read().count, 2);
  assert.ok(Math.abs(read().total - Math.sqrt(2)) < 1e-9);
});

test('旧档晚期零完整度保留危壳，不因壳伤转为乳养', () => {
  const chat = setup(['卵生', '胎生'], 230);
  Object.assign(organ(chat, 1), { reserve: 0.002, integrity: 0 });
  pass(chat, 1);
  assert.equal(organ(chat, 1).state, 'active');
  assert.equal(organ(chat, 1).integrity, 0.01);
  assert.equal(fetus(chat, 1).amnionDurability, 100);
  assert.equal(getNourishmentSnapshot(profile(chat)).milkCount, 0);
  pass(chat, 24);
  assert.equal(organ(chat, 1).state, 'active');
  assert.equal(getNourishmentSnapshot(profile(chat)).milkCount, 0);
});

test('蓄养跨 98 日不重抽，140 日后才移交一次，破膜锁定生胎', () => {
  const chat = setup(['胎转卵生'], 97);
  Object.assign(fetus(chat, 1), { health: 90, shellReserve: 0.85 });
  pass(chat, 24);
  assert.equal(fetus(chat, 1).shellFate, 'candidate');
  const reloaded = JSON.parse(JSON.stringify(chat));
  fetus(reloaded, 1).amnionDurability = 0;
  pass(reloaded, 24);
  assert.equal(fetus(reloaded, 1).shellFate, 'live');
  pass(chat, 43 * 24);
  assert.equal(organ(chat, 1).kind, 'yolk');
  assert.equal(organ(chat, 1).shellStart, 140);
  const carried = organ(chat, 1).reserve;
  pass(chat, 24);
  assert.equal(organ(chat, 1).reserve, carried);
});

test('六档安胎：日内分段、整日与存读档的沉积一致', () => {
  const gains = [];
  for (const care of ['abusive', 'neglect', 'unaware', 'normal', 'attentive', 'devoted']) {
    const chat = setup(['卵生']);
    profile(chat).pregnant.prenatalCare = care;
    assert.equal(organ(chat, 1).reserve, 0);
    const split = structuredClone(chat);
    pass(chat, 24);
    pass(split, 12);
    const saved = JSON.parse(JSON.stringify(split));
    pass(saved, 12);
    assert.ok(Math.abs(organ(chat, 1).reserve - organ(saved, 1).reserve) < 1e-9, care);
    gains.push(organ(chat, 1).reserve);
  }
  assert.ok(gains.every((v, i) => v > (gains[i - 1] ?? 0)), JSON.stringify(gains));
});

test('手术产晚期危壳进入待孵，异期幼胎仍按自身孕日带膜出生', () => {
  const chat = setup(['卵生', '卵生', '卵生'], 265);
  for (const f of profile(chat).pregnant.fetuses) delete f.sacId;
  organ(chat, 1).reserve = 0.78;
  organ(chat, 2).integrity = 0;
  fetus(chat, 3).conceivedAtDays = 120;
  birth(chat);
  assert.equal(profile(chat).hatchingEggs.length, 2);
  assert.ok(profile(chat).hatchingEggs.some(egg => egg.shellIntegrity === 0.01));
  assert.deepEqual(profile(chat).children.map(c => c.birth.eggReason), ['unshelled']);
  assert.ok(profile(chat).children.every(c => c.birth.membrane));
});

test('四核讯号先加总，潰散核有真实缺养且继续再凝聚', () => {
  const chat = setup(Array(4).fill('不定型'));
  assert.equal(getLaborSignal(profile(chat)).ratio, 2);
  organ(chat, 1).integrity = 0;
  pass(chat, 12);
  assert.ok(organ(chat, 1).integrity > 0);
  assert.ok(fetus(chat, 1).health < 50);
});

test('十胎五型跨排：六档均只用一池，日内读档不重复扣款', () => {
  for (const care of ['abusive', 'neglect', 'unaware', 'normal', 'attentive', 'devoted']) {
    const chat = setup(Array(2).fill(['胎生', '卵胎生', '卵生', '胎转卵生', '不定型']).flat());
    profile(chat).pregnant.prenatalCare = care;
    for (const id of [2, 7]) Object.assign(organ(chat, id), { state: 'depleted', reserve: 0 });
    for (const id of [4, 9]) Object.assign(fetus(chat, id), { shellReserve: 0.2, shellFate: 'live' });
    pass(chat, 6);
    const loaded = JSON.parse(JSON.stringify(chat));
    pass(loaded, 6);
    pass(chat, 6);
    const b = getNourishmentSnapshot(profile(loaded));
    assert.equal(b.count, 10, care);
    assert.equal(b.total, 5);
    assert.equal(b.milkBudget, 1);
    assert.deepEqual(profile(loaded).pregnant.uterineMilk, profile(chat).pregnant.uterineMilk);
    for (let id = 1; id <= 10; id++) {
      assert.equal(organ(loaded, id).reserve, organ(chat, id).reserve);
      assert.equal(fetus(loaded, id).health, fetus(chat, id).health);
    }
  }
});

test('转卵事件按胎每日一次，不额外加健康，98 日后不得改判', () => {
  const chat = setup(['胎转卵生'], 97);
  // 该种子的候选抽值约 0.632，只有加上 0.15 才通过。
  enablePooledConception(profile(chat).base, 0, { seed: 'calib-10' });
  fetus(chat, 1).shellReserve = 0.2;
  const event = () => applyToolCall(chat, { name: 'bsFetalEvent', arguments: {
    female: 'A', kind: 'shell', change: 'slight_increase', time: '早晨', content: '受到转卵祝福',
  } });
  assert.equal(event().applied, true);
  event();
  assert.equal(profile(chat).pregnant.fetalEvents.filter(e => e.counted).length, 1);
  assert.equal(fetus(chat, 1).health, 50);
  pass(chat, 24);
  assert.equal(fetus(chat, 1).shellFate, 'candidate');
  assert.equal(event().applied, false);
});

test('同刻达到转卵门槛和破膜时，保留胎盘与备用量', () => {
  const chat = setup(['胎转卵生'], 140);
  Object.assign(fetus(chat, 1), { shellReserve: 0.9, shellFate: 'candidate', amnionDurability: 0 });
  pass(chat, 1);
  assert.equal(fetus(chat, 1).shellFate, 'live');
  assert.equal(organ(chat, 1).kind, 'placenta');
  assert.ok(fetus(chat, 1).shellReserve > 0);
});

test('敲击溃散核协助凝聚，存读档保留冷却与共鸣账', () => {
  const chat = setup(['不定型']);
  organ(chat, 1).integrity = 0;
  const knock = state => applyToolCall(state, { name: 'bsAssistFetalPosition', arguments: {
    female: 'A', action: 'knock', fetusIndex: 0,
  } });
  const result = knock(chat);
  assert.ok(result.applied, result.message);
  assert.ok(organ(chat, 1).integrity > 0);
  assert.ok(fetus(chat, 1).health < 50);
  const loaded = JSON.parse(JSON.stringify(chat));
  assert.equal(knock(loaded).applied, false);
  assert.equal(profile(loaded).pregnant.uterineMilk.coreEvents.length, 1);
});

test('胎转卵未离壁即出生，第三产程仍保留胎盘且不产生孵化蛋', () => {
  const chat = setup(['胎转卵生']);
  const pregnancy = profile(chat).pregnant;
  const child = fetus(chat, 1);
  child.shellFate = 'live';
  releaseDeliveredFetuses(pregnancy, [child]);
  assert.equal(getThirdStageOrgans(pregnancy).length, 1);
  assert.equal(getThirdStageOrgans(pregnancy)[0].kind, 'placenta');
  assert.equal(profile(chat).hatchingEggs, undefined);
});

test('同一照料与事件条件下跨 98、140、196 日，逐日和七日快进的转型与存量一致', () => {
  for (const type of ['卵生', '胎转卵生']) {
    const run = step => {
      const chat = setup([type], 91);
      if (type === '胎转卵生') Object.assign(fetus(chat, 1), { shellReserve: 0.6, health: 99 });
      for (let d = 91; d < 203; d += step) pass(chat, step * 24);
      const o = organ(chat, 1);
      assert.equal(o.kind, 'yolk');
      assert.ok(o.reserve > 0);
      assert.equal(profile(chat).pregnant.effectivePregnantDays, 203);
      return [o.reserve, o.shellStart, fetus(chat, 1).shellFate];
    };
    const daily = run(1), batch = run(7);
    assert.ok(Math.abs(daily[0] - batch[0]) < 1e-8, type + ' ' + JSON.stringify({ daily, batch }));
    assert.deepEqual(daily.slice(1), batch.slice(1));
  }
});

test('有角色种子时，98 日候选抽签不受快进切段和其他随机调用影响', () => {
  const outcomes = new Set();
  for (let i = 1; i <= 12; i++) {
    function decide(step, roll) {
      const chat = setup(['胎转卵生'], 91);
      enablePooledConception(profile(chat).base, 0, { seed: 'calib-' + i });
      Math.random = () => roll;
      for (let d = 91; d < 98; d += step) pass(chat, step * 24);
      return fetus(chat, 1).shellFate;
    }
    const fate = decide(7, 0.99);
    assert.equal(decide(1, 0.01), fate);
    outcomes.add(fate);
  }
  assert.deepEqual(outcomes, new Set(['candidate', 'live']));
});

test('十胎从胚前期与孕中期快进，核位置、器官、胎重、健康和后续随机序列与逐日相同', () => {
  const types = Array(2).fill(['胎生', '卵胎生', '卵生', '胎转卵生', '不定型']).flat();
  for (const [start, days, stage] of [[1, 14, '胚前期'], [91, 35, '孕早期'], [185, 21, '孕中期']]) {
    function run(step) {
      const chat = setup(types, start);
      const p = profile(chat);
      p.base.stage = stage;
      p.immune.miscarriage = true;
      p.pregnant.prenatalCare = 'devoted';
      enablePooledConception(p.base, 0, { seed: 'calib-1' });
      Math.random = createSeededRandom('roll-1');
      setRoutineFetalEventsEnabled(true);
      for (let i = 0; i < days; i += step) pass(chat, step * 24);
      const g = profile(chat).pregnant;
      assert.equal(g.effectivePregnantDays, start + days);
      assert.equal(profile(chat).__routineCollect, undefined);
      if (step === days && start >= 91) {
        assert.equal(g.fetalEvents.filter(e => e.origin === 'routine').length, 1);
      }
      return { nextRoll: Math.random(), organs: g.nutrients, milk: g.uterineMilk,
        fetuses: g.fetuses.map(f => [f.embryoId, f.health, f.weight, f.shellFate, f.shellReserve, f.position]) };
    }
    assert.deepEqual(run(days), run(1));
  }
});

test('五胚型共用供给增重上限、每周对数上限及胎重范围', () => {
  for (const embryoType of ['胎生', '卵胎生', '卵生', '胎转卵生', '不定型']) {
    const grow = (supply, health = 50, weight = 1) => {
      const f = { embryoType, health, weight };
      settleFetalHealthWeek(f, { supply });
      return f.weight;
    };
    assert.equal(grow(2), Math.exp(0.018 * Math.log(2)), embryoType);
    assert.equal(grow(3), grow(2));
    assert.equal(grow(0.01), Math.exp(-0.03));
    assert.equal(grow(2, 100, 3), 3);
    assert.equal(grow(0.05, 10, 0.33), 0.33);
  }
});

function corePair(shared = false) {
  const chat = setup(['不定型','不定型']);
  const g = profile(chat).pregnant;
  for (const o of g.nutrients) o.position = { side: 0, height: -2, face: 'cavity' };
  for (const id of [1,2]) Object.assign(fetus(chat,id), { descentStage: -2, lane: id === 1 ? 0 : 2 });
  if (shared) {
    const o = organ(chat,1);
    o.embryoIds = [1,2];
    g.nutrients = [o];
    fetus(chat,2).nutrientId = o.id;
    reconcileNourishment(profile(chat));
  }
  Math.random = () => 0;
  return chat;
}

const coreCall = (chat, coreEvent, otherFetusIndex) => applyToolCall(chat, {
  name: 'bsAssistFetalPosition', arguments: { female: 'A', action: 'core', coreEvent, fetusIndex: 0, otherFetusIndex },
});
const coreLog = chat => profile(chat).pregnant.uterineMilk?.coreEvents || [];

test('共同呼唤合流，跨档共用召唤额，当日不能再分裂，次日主动分离', () => {
  const chat = corePair();
  const result = coreCall(chat, 'joint_call', 1);
  assert.ok(result.applied, result.message);
  const saved = JSON.parse(JSON.stringify(chat));
  assert.equal(organ(saved,1), organ(saved,2));
  assert.equal(fetus(saved,1).supplyShare, 0.5);
  assert.equal(coreLog(saved).filter(e => e.type === 'summon').length, 2);
  assert.equal(coreCall(saved, 'voluntary_separation').applied, false);
  pass(saved,24);
  const before = profile(saved).pregnant.fetuses.map(f => [f.weight,f.health,f.sacId]);
  assert.ok(coreCall(saved, 'voluntary_separation').applied);
  assert.notEqual(organ(saved,1),organ(saved,2));
  assert.equal(organ(saved,1).integrity,0.95);
  assert.deepEqual(profile(saved).pregnant.fetuses.map(f => [f.weight,f.health,f.sacId]),before);
  assert.equal(coreCall(saved,'story_fusion',1).applied,false);
});

test('剧情合流和分裂只处理明确事件，失败存档不能原地重掷', () => {
  const chat = corePair();
  Math.random = () => 0.99;
  const missed = coreCall(chat,'story_fusion',1);
  assert.ok(missed.applied);
  assert.match(missed.message,/维持原状/);
  const loaded = JSON.parse(JSON.stringify(chat));
  Math.random = () => 0;
  assert.equal(coreCall(loaded,'story_fusion',1).applied,false);
  assert.notEqual(organ(loaded,1),organ(loaded,2));
  const fused = corePair();
  assert.ok(coreCall(fused,'story_fusion',1).applied);
  assert.equal(organ(fused,1),organ(fused,2));
  const split = corePair(true);
  assert.ok(coreCall(split,'story_interference').applied);
  assert.notEqual(organ(split,1),organ(split,2));
});

test('反向召唤验证同核、相反方向、冷却、六小时额度与产兆限制', () => {
  for (const invalid of ['different','sameSide','cooldown','quota','labor','unknown']) {
    const chat = corePair(invalid !== 'different');
    if (invalid === 'sameSide') fetus(chat,2).lane = 1;
    if (invalid === 'cooldown') fetus(chat,2).knockReadyAt = 30;
    if (invalid === 'quota') profile(chat).pregnant.uterineMilk = {coreEvents:[{type:'summon',steps:1,memberIds:[2],windowId:0}]};
    if (invalid === 'labor') profile(chat).base.stage = '产兆前驱';
    if (invalid === 'unknown') fetus(chat,2).pendingImplantation = true;
    assert.equal(coreCall(chat,'opposite_summon',1).applied,false,invalid);
  }
  const valid = corePair(true);
  assert.ok(coreCall(valid,'opposite_summon',1).applied);
  assert.notEqual(organ(valid,1),organ(valid,2));
  assert.ok(fetus(valid,1).knockReadyAt > 0 && fetus(valid,2).knockReadyAt > 0);
  assert.equal(coreLog(valid).filter(e => e.type === 'summon').length,1);
});

test('剧烈外伤每核只伤一次，分裂后的新核不再挨同一击', () => {
  const chat = corePair(true);
  const trauma = () => applyToolCall(chat, { name:'bsFetalEvent', arguments:{
    female:'A',kind:'trauma',change:'severe_decrease',time:'清晨',content:'受到剧烈撞击',
  } });
  assert.ok(trauma().applied);
  assert.equal(coreLog(chat).filter(e=>e.trigger==='severe_trauma').length,1);
  assert.notEqual(organ(chat,1),organ(chat,2));
  const after = organ(chat,1).integrity;
  assert.ok(after < 0.95);
  assert.equal(organ(chat,2).integrity,after);
  trauma();
  assert.equal(organ(chat,1).integrity,after);
  assert.equal(organ(chat,2).integrity,after);
});

test('共核分食严重不均只在故事日界触发，均分不触发', () => {
  for (const unequal of [false,true]) {
    const chat = corePair(true);
    organ(chat,1).position = { side:-2, height:-2, face:'anterior' };
    fetus(chat,1).supplyShare = unequal ? 0.8 : 0.5;
    fetus(chat,2).supplyShare = unequal ? 0.2 : 0.5;
    pass(chat,23);
    assert.equal(organ(chat,1),organ(chat,2));
    pass(chat,1);
    assert.equal(coreLog(chat).filter(e=>e.trigger==='supply_imbalance').length,unequal?1:0);
    assert.equal(organ(chat,1) !== organ(chat,2),unequal);
  }
});

test('先露通过时仅部分和边缘扎根判挤脱，失败读档不重掷', () => {
  for (const side of [1,-2]) for (const success of [true,false]) {
    const chat = setup(['胎生','不定型'],270);
    const p = profile(chat);
    p.base.stage = '第二产程';
    Object.assign(p.pregnant,{laborPhase:'胎体下降',presentingEmbryoId:1,laborBirthNumber:1});
    fetus(chat,1).descentStage=0;
    organ(chat,1).position={side:0,height:-3,face:'posterior'};
    organ(chat,2).position={side,height:0,face:'anterior'};
    Math.random = () => success ? 0 : 0.99;
    const sync = state => applyToolCall(state,{name:'bsUpdateCharacterStatus',arguments:{female:'A',options:{}}});
    sync(chat);
    assert.equal(fetus(chat,1).descentStage,1);
    const o = organ(chat,2);
    assert.equal(o.position.face,success?'cavity':'anterior');
    assert.equal(o.integrity<1,success);
    const loaded=JSON.parse(JSON.stringify(chat));
    Math.random=()=>0;
    sync(loaded);
    assert.equal(organ(loaded,2).integrity,o.integrity);
    assert.equal(organ(loaded,2).position.face,o.position.face);
  }
});

test('合流失败不连通两个核的额度，同一来源跨时重送也不能重掷', () => {
  const chat = corePair();
  const g = profile(chat).pregnant;
  g.uterineMilk = { ratios: {}, coreEvents: [
    { type: 'draw', amount: 0.04, storyDay: 0, windowId: 0, organId: organ(chat,1).id, memberIds: [1] },
  ] };
  const call = { name: 'bsAssistFetalPosition', sourceId: 'scene-a:1', arguments: {
    female: 'A', action: 'core', coreEvent: 'story_fusion', fetusIndex: 0, otherFetusIndex: 1,
  } };
  Math.random = () => 0.99;
  assert.ok(applyToolCall(chat, call).applied);
  const loaded = JSON.parse(JSON.stringify(chat));
  const usage = id => getCoreWindowUsage(coreLog(loaded), { windowId: 0, memberIds: [id], organId: organ(loaded,id).id });
  assert.equal(usage(1).drawLossUsed, 0.04);
  assert.equal(usage(2).drawLossUsed, 0);
  pass(loaded,1);
  Math.random = () => 0;
  assert.equal(applyToolCall(loaded, call).applied, false);
  assert.notEqual(organ(loaded,1),organ(loaded,2));
  assert.ok(coreCall(loaded,'story_fusion',1).applied);
  assert.equal(organ(loaded,1),organ(loaded,2));
  assert.equal(usage(2).drawLossUsed, 0.04);
});

test('合流保持加权供养及讯号，读档重整不舍入核效率', () => {
  const chat = corePair();
  Object.assign(organ(chat,1), { efficiency: 1.13, integrity: 0.93 });
  Object.assign(organ(chat,2), { efficiency: 0.86, integrity: 0.71 });
  const sum = 1.13 * 0.93 + 0.86 * 0.71;
  assert.ok(coreCall(chat,'story_fusion',1).applied);
  const loaded = JSON.parse(JSON.stringify(chat));
  reconcileNourishment(profile(loaded));
  const merged = organ(loaded,1);
  assert.equal(merged,organ(loaded,2));
  assert.ok(Math.abs(merged.efficiency * merged.integrity * 2 - sum) < 1e-12);
});

test('分裂两核共用旧窗的剩余取养额度，下一窗才重置', () => {
  const chat = corePair(true);
  profile(chat).pregnant.uterineMilk = { ratios: {}, coreEvents: [
    { type: 'draw', amount: 0.03, storyDay: 0, windowId: 0, organId: organ(chat,1).id, memberIds: [1,2] },
  ] };
  assert.ok(coreCall(chat,'story_interference').applied);
  const knock = index => applyToolCall(chat, { name: 'bsAssistFetalPosition', arguments: {
    female: 'A', action: 'knock', fetusIndex: index,
  } });
  assert.ok(knock(0).applied);
  const o = organ(chat,2);
  const usage = win => getCoreWindowUsage(coreLog(chat), {windowId: win, organId: o.id, memberIds: o.embryoIds});
  assert.ok(usage(0).remaining.drawLoss < 1e-10);
  assert.equal(usage(1).remaining.drawLoss,0.05);
  assert.equal(knock(1).applied,false);
});

// 三排十二胎，Z0 与 Z2 的核投影到 Z1 的卵。各自的 row 和 lane 只写在胎儿上。
function mixedWomb(care = 'normal', seed = 1) {
  const chat = setup(['不定型','胎生','卵胎生','胎转卵生','卵生',
    '卵生','卵生','胎生','卵胎生','胎转卵生','不定型','不定型'], 112);
  const p = profile(chat);
  p.pregnant.prenatalCare = care;
  p.immune.miscarriage = p.immune.labor = true;
  enablePooledConception(p.base, 0, { seed: 'mixed-' + seed });
  const cells = ['D','C','F','G','E', 'A','B','D','C','E', 'D','C'];
  for (const f of p.pregnant.fetuses) {
    const id = f.embryoId;
    const cell = WOMB_CELLS[cells[id-1]];
    Object.assign(f, { row: Math.floor((id-1)/5), lane: cell.lane, descentStage: cell.level });
    const o = organ(chat,id);
    delete f.sacId;
    if (o.kind === 'placenta') o.position = { side: 0, height: -2, face: 'posterior' };
    if (o.kind === 'amorphous') {
      o.position = { side: id === 12 ? -1 : 1, height: -3, face: 'cavity' };
      o.efficiency = 0.7;
    }
    if (f.embryoType === '胎转卵生') Object.assign(f, {
      shellFate: id === 4 ? 'candidate' : 'live', shellReserve: id === 4 ? 0.87 : 0.3,
    });
    if (f.embryoType === '卵胎生') o.reserve = id === 3 ? 0.04 : 0.32;
    if (f.embryoType === '卵生') o.reserve = id === 6 ? 0.55 : 0.15;
  }
  fetus(chat,6).sacId = fetus(chat,7).sacId = 60;
  reconcileNourishment(p);
  return chat;
}

function previewMixed(chat, days = 1) {
  const p = profile(chat);
  const day = p.pregnant.effectivePregnantDays;
  const budget = getNourishmentSnapshot(p,day,days);
  return planOrganSpan(p,budget,{
    days, speed: 1, medRepairPerDay: 0, maternalActivity: getCoreActivity(p),
    shape: f => getFetusGrowthShape(p,f), ownDays: f => day - f.conceivedAtDays,
    eggDetails: unit => getEggDetails(p,unit,day),
  });
}

function mixedEvent(chat, event, id, otherId) {
  const index = n => profile(chat).pregnant.fetuses.findIndex(f=>f.embryoId===n);
  const saved = Math.random;
  Math.random = () => 0; // 固定这一次结构事件成功，资格与日限仍按真实引擎验算
  try {
    const result = applyToolCall(chat,{name:'bsAssistFetalPosition',arguments:{
      female:'A',action:'core',coreEvent:event,fetusIndex:index(id),
      ...(otherId ? { otherFetusIndex:index(otherId) } : {}),
    }});
    assert.ok(result.applied, result.message);
    assert.doesNotMatch(result.message,/维持原状/);
  } finally { Math.random = saved; }
}

test('跨排寄附取同壳轮廓联集，三核竞争同一可用卵黄，换序不改变扣量', () => {
  const chat = mixedWomb();
  const before = JSON.stringify(profile(chat));
  const plan = previewMixed(chat);
  assert.equal(JSON.stringify(profile(chat)), before);
  const hits = plan.transfers.transfers.filter(t=>t.allocatedSupply>0);
  assert.equal(hits.length,3);
  assert.ok(hits.every(t=>t.sourceOrganId===organ(chat,6).id));
  const debit = hits.reduce((s,t)=>s+t.allocatedYolk,0);
  assert.ok(Math.abs(debit-0.15*SYMBIOTIC_YOLK_UNIT)<1e-12);
  profile(chat).pregnant.nutrients.reverse();
  profile(chat).pregnant.fetuses.reverse();
  assert.deepEqual(previewMixed(chat).transfers,plan.transfers);
});

test('合流核承接跨排补给时按有效分食比例补缺，保留各自胎位和深度', () => {
  const chat = mixedWomb();
  organ(chat,7).reserve=0.6;
  const slots = () => [1,11].map(id=>[getFetusRow(fetus(chat,id)),getFetusCell(fetus(chat,id))]);
  const original=slots();
  mixedEvent(chat,'story_fusion',1,11);
  assert.deepEqual(slots(),original);
  fetus(chat,1).supplyShare=0.65;
  fetus(chat,11).supplyShare=0.35;
  const {coreAdjustments}=previewMixed(chat).transfers;
  const credit=coreAdjustments.find(c=>c.coreId===organ(chat,1).id);
  assert.ok(credit.supplyGain>0);
  const first=credit.memberGains.find(m=>m.embryoId===1);
  assert.ok(Math.abs(first.supplyGain/credit.supplyGain-0.65)<1e-10, JSON.stringify(credit));
});

function checkMixedLinks(chat) {
  const g = profile(chat).pregnant;
  assert.equal(g.fetuses.length,12);
  const positions = new Set();
  const organs = new Map(g.nutrients.map(o=>[o.id,o]));
  assert.equal(organs.size,g.nutrients.length);
  const ids = g.nutrients.flatMap(o=>o.embryoIds).sort((a,b)=>a-b);
  assert.deepEqual(ids,Array.from({length:12},(_,i)=>i+1));
  for (const f of g.fetuses) {
    const o=organs.get(f.nutrientId);
    assert.ok(o.embryoIds.includes(f.embryoId));
    assert.ok(Number.isFinite(f.health) && f.health>=0 && f.health<=100);
    assert.ok(Number.isFinite(f.weight) && f.weight>=0.33 && f.weight<=3);
    positions.add(getFetusRow(f)+'/'+getFetusCell(f));
  }
  assert.equal(positions.size,12);
  for (const row of new Set(g.fetuses.map(getFetusRow))) {
    assert.ok(g.fetuses.filter(f=>getFetusRow(f)===row).length<=5);
  }
  for (const o of organs.values()) {
    assert.ok(o.integrity>=0 && o.integrity<=1);
    if (o.kind==='yolk') assert.ok(o.reserve>=0 && o.reserve<=1);
    if (o.kind!=='amorphous') continue;
    assert.ok(o.embryoIds.length>0 && !Object.hasOwn(o.position,'row'));
    const sum = o.embryoIds.reduce((s,id)=>s+(fetus(chat,id).supplyShare??1),0);
    assert.ok(Math.abs(sum-1)<0.002);
  }
}

function checkMixedBalance(chat) {
  const {transfers,sourceAdjustments,coreAdjustments} = previewMixed(chat).transfers;
  const sum = (items,key)=>items.reduce((n,m)=>n+m[key],0);
  assert.equal(new Set(transfers.map(t=>t.coreId)).size,transfers.length);
  for (const source of sourceAdjustments) {
    const credits=coreAdjustments.filter(a=>a.sourceOrganId===source.sourceOrganId);
    const gained=credits.reduce((n,a)=>n+sum(a.memberGains,'supplyGain'),0);
    const o=profile(chat).pregnant.nutrients.find(o=>o.id===source.sourceOrganId);
    const debit=o.kind==='yolk' ? -source.reserveDelta*o.embryoIds.length/SYMBIOTIC_YOLK_UNIT
      : sum(source.memberDeductions,'supplyDeducted');
    assert.ok(Math.abs(gained-debit)<1e-10);
    if (o.kind==='yolk') {
      assert.ok(o.reserve + source.reserveDelta >= 0.20-1e-10);
      assert.ok(-source.reserveDelta*o.embryoIds.length<=0.15*SYMBIOTIC_YOLK_UNIT+1e-10);
    }
    if (debit>0) assert.ok(!coreAdjustments.some(a=>a.coreId===o.id && a.supplyGain>0));
  }
  return transfers.filter(t=>t.allocatedSupply>0).length;
}

test('跨排寄附实际扣量与计划一致，离开投影即停，不因读档复扣', () => {
  const chat=mixedWomb();
  const other=JSON.parse(JSON.stringify(chat));
  for (const id of [1,11,12]) organ(other,id).position={side:0,height:-2,face:'cavity'};
  const delta=previewMixed(chat,0.25).transfers.sourceAdjustments.find(s=>s.sourceOrganId===organ(chat,6).id).reserveDelta;
  assert.ok(delta<0);
  pass(chat,6);
  pass(other,6);
  assert.ok(Math.abs(organ(chat,6).reserve-organ(other,6).reserve-delta)<1e-10);
  const loaded=JSON.parse(JSON.stringify(chat));
  for (const id of [1,11,12]) organ(loaded,id).position={side:0,height:-2,face:'cavity'};
  pass(loaded,6);
  pass(other,6);
  assert.ok(Math.abs(organ(loaded,6).reserve-organ(other,6).reserve-delta)<1e-10);
});

function runMixed(care, seed, step, routine) {
  let chat=mixedWomb(care,seed);
  const p=()=>profile(chat).pregnant;
  Math.random=createSeededRandom('mixed-events-'+seed);
  setRoutineFetalEventsEnabled(routine);
  const samples=[];
  let transfers=0;
  const advance=days=>{
    checkMixedLinks(chat);
    transfers+=checkMixedBalance(chat);
    pass(chat,days*24);
    checkMixedLinks(chat);
    if (step>1) chat=JSON.parse(JSON.stringify(chat));
  };
  const snapshot=()=>JSON.parse(JSON.stringify({
    day:p().effectivePregnantDays, stage:profile(chat).base.stage,
    organs:p().nutrients, milk:p().uterineMilk, signal:getLaborSignal(profile(chat)),
    members:p().fetuses.map(f=>[f.embryoId,f.nutrientId,f.sacId,f.row,f.lane,f.descentStage,f.health,
      f.weight,f.amnionDurability,f.shellFate,f.shellReserve,f.supplyShare,f.companionEggCount]),
  }));
  const change=(kind,a,b)=>{
    const before=p().fetuses.map(f=>[f.embryoId,f.sacId,f.row,f.lane,f.descentStage,f.health,f.weight]);
    mixedEvent(chat,kind,a,b);
    assert.deepEqual(p().fetuses.map(f=>[f.embryoId,f.sacId,f.row,f.lane,f.descentStage,f.health,f.weight]),before);
    checkMixedLinks(chat);
    if (step>1) chat=JSON.parse(JSON.stringify(chat));
  };
  assert.equal(checkMixedBalance(chat),3);
  change('joint_call',1,11);
  assert.equal(organ(chat,1),organ(chat,11));
  assert.equal(getFetusRow(fetus(chat,1)),0);
  assert.equal(getFetusRow(fetus(chat,11)),2);
  assert.equal(checkMixedBalance(chat),2);
  advance(1);
  change('voluntary_separation',11);
  assert.notEqual(organ(chat,1),organ(chat,11));
  samples.push(snapshot());
  for (let week=1;week<=20;week++) {
    const target=112+week*7;
    while (p().effectivePregnantDays<target) advance(Math.min(step,target-p().effectivePregnantDays));
    assert.equal(p().effectivePregnantDays,target);
    samples.push(snapshot());
  }
  assert.equal(organ(chat,4).kind,'yolk');
  assert.equal(organ(chat,10).kind,'placenta');
  assert.equal(organ(chat,3).state,'depleted');
  return {samples,transfers};
}

test('五型三排十二胎：跨排合流再分裂，从112日至252日逐日与每周快进读档一致', () => {
  const allCare=['abusive','neglect','unaware','normal','attentive','devoted'];
  const full=process.env.BS_MIXED_LONG==='1';
  for (const care of full ? allCare : ['normal']) {
    for (const routine of full ? [false,true] : [true]) {
      for (const seed of full ? [1,2,3] : [1]) {
        const day=runMixed(care,seed,1,routine);
        const week=runMixed(care,seed,7,routine);
        for (const [i,expected] of day.samples.entries()) {
          assert.deepEqual(week.samples[i],expected,[care,routine,seed,expected.day].join('/'));
        }
        if (full) console.log(care,routine,seed,day.samples.length,day.transfers);
      }
    }
  }
});

test('大窝母体三种来源同投影：核间原有余量优先，胎盘保留七成，余量耗尽才改取卵黄', () => {
  const chat=setup(['不定型','胎生','卵胎生','胎转卵生','卵生','不定型'],150);
  const p=profile(chat);
  p.base.race='触手怪';
  for (const f of p.pregnant.fetuses) {
    f.race='触手怪';
    const cell=WOMB_CELLS[['A','C','E','F','D','D'][f.embryoId-1]];
    Object.assign(f,{row:f.embryoId===6?1:0,descentStage:cell.level,lane:cell.lane});
  }
  const target=organ(chat,1), placenta=organ(chat,2), egg=organ(chat,5), donor=organ(chat,6);
  target.position={side:0,height:-2,face:'cavity'};
  target.efficiency=0.3;
  donor.position={side:0,height:-2,face:'anterior'};
  donor.efficiency=1.2;
  placenta.position={side:0,height:-2,face:'posterior'};
  placenta.efficiency=0.83;
  organ(chat,4).position={side:2,height:-2,face:'anterior'};
  egg.reserve=0.6;
  const transfer = (expected) => {
    const plan=previewMixed(chat);
    const tx=plan.transfers.transfers.filter(t=>t.allocatedSupply>0);
    assert.equal(tx.length,1);
    assert.equal(tx[0].coreId,target.id);
    assert.equal(tx[0].sourceOrganId,expected.id);
    const gain=plan.transfers.coreAdjustments.find(a=>a.coreId===target.id).memberGains[0];
    const original=plan.cores.find(c=>c.source.id===target.id).source.members[0];
    assert.ok(Math.abs(plan.amounts.get(1)-original.supplyAmount-gain.supplyGain)<1e-10);
    assert.ok(plan.amounts.get(1)<=original.demand);
    return plan;
  };
  const first=transfer(donor);
  assert.ok(first.amounts.get(6)>=1);
  assert.ok(first.transfers.transfers[0].allocatedSupply<=0.2);
  donor.efficiency=0.4;
  const second=transfer(placenta);
  assert.ok(Math.abs(second.amounts.get(2)-0.7)<1e-10);
  placenta.efficiency=0.69;
  const third=transfer(egg);
  const baseline = 0.69 * getNourishmentSnapshot(p).shareFactors.get(2);
  assert.equal(third.amounts.get(2),baseline);
  assert.equal(egg.reserve,0.6);
  for (const stage of ['产兆前驱','第一产程','第二产程']) {
    p.base.stage=stage;
    assert.deepEqual(previewMixed(chat).transfers.transfers,[]);
  }
});

test('跨排寄附在硬壳、库存底线、压迫、扎根及溃散时停止', () => {
  for (const reason of ['mature','floor','compressed','rooted','collapsed']) {
    const chat=mixedWomb();
    const p=profile(chat);
    assert.equal(checkMixedBalance(chat),3);
    if (reason==='mature') {
      p.pregnant.effectivePregnantDays=266;
      organ(chat,6).reserve=organ(chat,7).reserve=0.8;
      assert.ok(getEggDetails(p,[fetus(chat,6),fetus(chat,7)]).maturity>=0.8);
    }
    if (reason==='floor') organ(chat,6).reserve=0.2;
    for (const id of [1,11,12]) {
      const o=organ(chat,id);
      if (reason==='compressed') Object.assign(o,{compressedBy:2,compressedUntil:1440});
      if (reason==='rooted') o.position.face='anterior';
      if (reason==='collapsed') o.integrity=0.19;
    }
    assert.equal(checkMixedBalance(chat),0,reason);
  }
});

function thirdStageRecords(p) {
  return JSON.stringify({
    children:p.children.map(c => [c.id,c.birthEmbryoId,c.birthPregnancy,c.birth]),
    eggs:p.hatchingEggs ?? [],
  });
}

function verifyThirdStage(chat, expected) {
  const records = thirdStageRecords(profile(chat));
  let observed = false;
  for (let i=0; i<240; i++) {
    const p = profile(chat);
    const q = p.pregnant;
    assert.equal(thirdStageRecords(p), records, '产后不得改写孩子或待孵交接');
    assert.equal(q.fetuses.length, 0);
    assert.equal(q.fetusesCount, 0);
    const remaining = getThirdStageOrgans(q);
    if (p.base.stage === '第三产程' && q.laborPhase === '供养器官娩出') {
      assert.ok(!observed && expected.length);
      // 1.7.5：逐件排出，排掉的器官出列，还在的必须是原本那几件（不复活、不重复）
      const keys = expected.map(([id,kind]) => `${id}:${kind}`);
      assert.ok(remaining.every(o => keys.includes(`${o.id}:${o.kind}`)));
      assert.ok(remaining.length > 0 || (q.afterbirth ?? []).length > 0);
      assert.equal(q.nutrients.filter(o => o.kind !== 'yolk').length, remaining.length);
    } else {
      assert.equal(remaining.length, 0);
      assert.equal(q.nutrients?.length ?? 0, 0);
      if (p.base.stage === '产后恢复') {
        assert.ok(observed);
        for (const key of ['uterineMilk','membraneWear','pregnancyKey','inletContest','inletPelvicZ','prenatalCare','deliveredBulk','deliveredNursing','deliveredMaxWeight']) {
          assert.equal(q[key], undefined, key);
        }
        assert.equal(q.deliveredCount ?? 0, 0);
        assert.equal(q.presentingEmbryoId ?? null, null);
        pass(chat, 24);
        assert.equal(thirdStageRecords(profile(chat)), records);
        assert.equal(profile(chat).pregnant.nutrients?.length ?? 0, 0);
        return chat;
      }
      assert.equal(p.base.stage, '第三产程');
      assert.equal(q.laborPhase, '产后观察');
      observed = true;
    }
    pass(chat, 0.1);
    chat = JSON.parse(JSON.stringify(chat));
  }
  assert.fail('第三产程未结束');
}

// 从实际产后第 1 天分岔，逐日读档与整段快进在最后一颗蛋破壳后第 30 天汇合。
function verifyEggHatching(recovery) {
  const reload = state => JSON.parse(JSON.stringify(state));
  const p = profile(recovery);
  const eggs = p.hatchingEggs ?? [];
  const pending = eggs.flatMap(e => e.members);
  const direct = p.children.length;
  const expected = direct + pending.length;
  const last = eggs.length ? Math.max(...eggs.map(getEggHatchMinute)) : recovery.minutesPassed + 1440;
  const remaining = last - recovery.minutesPassed;
  assert.ok(remaining > 1);
  const advance = (chat, minutes) => {
    const result = applyToolCall(chat, {name:'bsPassedTime', arguments:{day:minutes/1440}});
    assert.ok(result.applied,result.message);
    return reload(chat);
  };
  let daily = reload(recovery);
  if (eggs.length) assert.equal(resolveRegistryChildSource(daily,{motherName:'A',childIndex:direct}),null);
  const end = daily.minutesPassed + remaining;
  while (end - daily.minutesPassed > 1) {
    daily = advance(daily, Math.min(1440,end - daily.minutesPassed - 1));
    // 没到期的蛋原封不动，到期的那几颗才变成孩子
    const waiting = eggs.filter(e => getEggHatchMinute(e) > daily.minutesPassed);
    assert.deepEqual(profile(daily).hatchingEggs ?? [],waiting);
    assert.equal(profile(daily).children.length,expected - waiting.flatMap(e => e.members).length);
  }
  daily = advance(daily,1);
  assert.equal(profile(daily).hatchingEggs,undefined);
  assert.equal(profile(daily).children.length,expected);
  const ids = profile(daily).children.map(c=>c.id);
  assert.equal(new Set(ids).size,expected);
  assert.deepEqual(ids.slice(0,direct),p.children.map(c=>c.id));
  assert.equal(profile(daily).children.at(-1).age === 0,pending.length>0);
  assert.equal(JSON.stringify(profile(daily).notify).includes('枚蛋已孵化'),pending.length>0);
  for (let day=0; day<30; day++) daily=advance(daily,1440);
  assert.deepEqual(profile(daily).children.map(c=>c.id),ids);
  const fast = advance(reload(recovery),remaining+30*1440);
  for (const chat of [daily,fast]) {
    const after = profile(chat);
    assert.equal(after.hatchingEggs,undefined);
    assert.equal(after.children.length,expected);
    assert.equal(new Set(after.children.map(c=>c.birthPregnancy)).size,1);
    assert.deepEqual(after.children.map(c=>c.birth.order).sort((a,b)=>a-b),Array.from({length:expected},(_,i)=>i+1));
    assert.equal(new Set(after.children.map(c=>c.birthEmbryoId)).size,expected);
    for (const m of pending) {
      const index = after.children.findIndex(c => c.birthEmbryoId === m.embryoId);
      const child = after.children[index];
      const egg = eggs.find(e => e.members.includes(m));
      assert.equal(child.birth.form,'egg');
      assert.equal(child.birthEmbryoId,m.embryoId);
      assert.equal(child.birthPregnancy,m.childRecord.birthPregnancy);
      assert.equal(child.fathers,m.fathers);
      assert.deepEqual(child.fetalMemories ?? [],m.memory ?? []);
      assert.ok(Math.abs(child.age-(chat.minutesPassed-getEggHatchMinute(egg))/525600)<1e-9);
      const source = registrationSource(chat,index);
      assert.equal(source.birthWeightRatio,child.birthWeightRatio);
      assert.equal(source.race,m.race);
      assert.ok(source.birth && source.prenatalLog);
    }
  }
  for (const [i,c] of profile(fast).children.entries()) {
    const other=profile(daily).children[i];
    assert.ok(Math.abs(c.age-other.age)<1e-9);
    assert.deepEqual(c.birth,other.birth);
  }
  return {days:p.bio.recoveryDays,registered:pending.length,converted:pending.filter(m=>m.embryoType==='胎转卵生').length};
}

function runNaturalMixed(care, seed, protectedStart, realisticLabor) {
  let chat = mixedWomb(care, seed);
  Math.random = createSeededRandom('mixed-events-' + seed);
  setRoutineFetalEventsEnabled(true);
  const stages = ['产兆前驱', '第一产程', '第二产程', '第三产程'];
  const seen = new Set();
  const registered = new Set();
  const rearLeads = new Set();
  let lock;
  let unbound = false, finalOrgans;
  let entrants, onset, blockedHours = 0, previousBlock;
  const sorted = ids => [...ids].sort((a,b) => a-b);
  for (let tick = 0; tick < 650; tick++) {
    const p = profile(chat);
    const q = p.pregnant;
    if (tick === (protectedStart ? 140 : 0)) {
      Object.assign(p.immune, { miscarriage:false, labor:false, realisticLabor });
    }
    const stage = p.base.stage;
    const ids = q.fetuses.map(f => f.embryoId);
    const eggs = p.hatchingEggs ?? [];
    const members = eggs.flatMap(e => e.members);
    const records = [...p.children.map(c => c.birthEmbryoId), ...members.map(m => m.embryoId)];
    const summary = status => ({care, seed, protectedStart, realisticLabor, onset,
      count:entrants?.length ?? 0, status, children:p.children.length, eggs:eggs.length,
      members:members.length, remaining:ids.length, rearLeads:rearLeads.size});
    if (!entrants && stage === '产后恢复') {
      assert.ok(!protectedStart && care === 'abusive' && seed === 1);
      assert.equal(ids.length + records.length, 0);
      return summary('loss');
    }
    if (stages.includes(stage)) seen.add(stage);
    if (!entrants && stage === '产兆前驱') {
      entrants = sorted(ids);
      onset = Math.round(q.effectivePregnantDays);
      if (protectedStart) assert.deepEqual(entrants, Array.from({length:12}, (_,i) => i+1));
      assert.equal(new Set(ids).size, ids.length);
      assert.ok(ids.length > 0);
    }
    if (entrants) {
      assert.deepEqual(sorted([...ids, ...records]), entrants, '在宫、自然出生、待孵蛋须逐胎守恒');
      assert.equal(q.fetusesCount, ids.length);
      assert.equal(q.deliveredCount ?? 0, records.length);
      const engaged = q.fetuses.filter(f => f.descentStage >= 0);
      if (engaged.length) {
        const lead = engaged.find(f => f.embryoId === q.presentingEmbryoId);
        assert.ok(lead, '入口或产道中必须有先露单位');
        assert.ok(Number.isInteger(q.inletPelvicZ * 2) && q.inletPelvicZ >= 0);
        if (lock?.id === lead.embryoId) assert.equal(q.inletPelvicZ,lock.z,'跨步及读档保持入口深度');
        lock = {id:lead.embryoId,z:q.inletPelvicZ};
        if (getFetusRow(lead) > 0) rearLeads.add(lead.embryoId);
        for (const other of engaged) {
          assert.ok(other === lead || other.inletIntruder || (lead.sacId && lead.sacId === other.sacId));
        }
      } else {
        assert.equal(q.inletPelvicZ,undefined);
        lock = undefined;
      }
      if (q.presentingEmbryoId != null) assert.ok(ids.includes(q.presentingEmbryoId));
      assert.equal(new Set(p.children.map(c => c.id)).size, p.children.length);
      assert.equal(new Set(p.children.map(c => c.birth.order)).size, p.children.length);
      for (const [index,c] of p.children.entries()) {
        assert.ok(c.id && c.birthPregnancy && c.birth.order >= 1 && c.birth.order <= records.length);
        if (!registered.has(c.id)) {
          const source = registrationSource(chat,index);
          assert.ok(source.birth && source.prenatalLog);
          assert.equal(source.birthWeightRatio,c.birthWeightRatio);
          assert.equal(source.birthCompanionEggCount,c.birthCompanionEggCount);
          assert.equal(source.race,c.race);
          assert.ok((source.fetalMemories ?? []).every(m => typeof m === 'string'));
          registered.add(c.id);
        }
        assert.equal(c.birth.mode, 'natural');
        assert.equal(c.birth.of, entrants.length);
        assert.equal(c.birthPregnancy, q.pregnancyKey);
      }
      for (const egg of eggs) {
        assert.ok(egg.birthPregnancy && egg.shellMaturity >= 0.25 && egg.amnionDurability > 0);
        assert.equal(egg.mode, 'natural');
        assert.equal(egg.birthPregnancy, q.pregnancyKey);
        assert.ok(egg.members.length && egg.shellIntegrity > 0);
        for (const m of egg.members) assert.ok(Number.isFinite(m.reserve) && m.weight > 0);
      }
      if (entrants.includes(6) && entrants.includes(7)) {
        // 入盆破膜可分开，进入产道后破膜仍须整组娩出。
        if (!unbound && ids.includes(6) && ids.includes(7) && !fetus(chat,6).sacId) {
          for (const id of [6,7]) {
            assert.ok(!fetus(chat,id).sacId && fetus(chat,id).descentStage <= 0);
            assert.equal(organ(chat,id).state, 'depleted');
          }
          unbound = true;
        }
        if (!unbound) assert.equal(ids.includes(6), ids.includes(7), '同壳两胎必须同时离场');
        for (const egg of eggs) {
          const group = egg.members.map(m => m.embryoId);
          assert.equal(group.includes(6), group.includes(7), '同壳两胎不得拆成两枚待孵蛋');
        }
      }
      if (stage === '第二产程') {
        const retained = q.nutrients.filter(o => o.kind !== 'yolk').map(o => [o.id,o.kind]);
        if (finalOrgans) assert.deepEqual(retained, finalOrgans, '胎盘与共生核必须保留至第三产程');
        finalOrgans = retained;
        assert.deepEqual(sorted(q.nutrients.flatMap(o => o.embryoIds)), sorted(ids));
        assert.ok(q.nutrients.every(o => o.kind !== 'yolk' || o.embryoIds.length > 0));
      }
      if (stage === '第三产程') {
        assert.deepEqual([...seen], stages);
        assert.equal(ids.length, 0);
        assert.equal(q.presentingEmbryoId, null);
        const result = summary('complete');
        result.phase = q.laborPhase;
        result.organs = finalOrgans.length;
        const recovery = verifyThirdStage(chat, finalOrgans);
        result.hatch = verifyEggHatching(recovery);
        return result;
      }
      const block = stage === '第二产程' && getLaborObstruction(p);
      if (block?.hardBlock && q.laborPhase === '胎体下降') {
        const key = JSON.stringify([block.type,block.embryoIds,ids,records]);
        blockedHours = key === previousBlock ? blockedHours + 1 : 0;
        previousBlock = key;
        if (blockedHours >= 24) {
          assert.ok(realisticLabor);
          assert.ok(block.embryoIds.length && block.embryoIds.every(id => ids.includes(id)));
          const blocked = q.fetuses.find(f => block.embryoIds.includes(f.embryoId));
          return {...summary(block.type), blockedId:blocked.embryoId, row:getFetusRow(blocked),
            remainingPositions:q.fetuses.map(f=>[f.embryoId,f.row,f.descentStage,f.embryoType,f.tendencyAngle])};
        }
      } else previousBlock = null;
    } else assert.equal(records.length, 0);
    pass(chat, entrants ? 1 : 24);
    chat = JSON.parse(JSON.stringify(chat));
  }
  assert.fail('未完成自然分娩，也未确认持续硬阻塞');
}

const naturalLong = process.env.BS_NATURAL_LONG === '1';
for (const care of naturalLong ? ['normal','abusive','neglect','unaware','attentive','devoted'] : ['normal']) {
  test('五型自然分娩与同壳交接 ' + care, () => {
    for (const seed of naturalLong ? [1,2,3] : [1]) {
      for (const protect of naturalLong ? [false,true] : [true]) {
        for (const realistic of naturalLong ? [false,true] : [false]) {
          const result = runNaturalMixed(care, seed, protect, realistic);
          if (naturalLong) console.log('NATURAL', JSON.stringify(result));
          if (!realistic && protect) assert.equal(result.status, 'complete');
          if (!realistic && protect && care === 'normal' && seed === 1) {
            assert.ok(result.children && result.members && result.eggs < result.members);
          }
        }
      }
    }
  });
}

// 从第二产程入口开始，以六分钟步长观察最后一胎离场与器官排出的边界。
function finishThirdStageCase(chat, kinds) {
  const p = profile(chat);
  const q = p.pregnant;
  const expected = q.nutrients.filter(o => o.kind !== 'yolk').map(o => [o.id,o.kind]);
  assert.deepEqual(expected.map(([,kind]) => kind).sort(), kinds.slice().sort());
  const count = q.fetuses.length;
  p.base.stage = '第二产程';
  Object.assign(q,{laborPhase:'胎体下降', presentingEmbryoId:1, laborBirthNumber:1});
  fetus(chat,1).descentStage = 0;
  Math.random = () => 0.99;
  for (let step=0; step<600; step++) {
    pass(chat,0.1);
    chat = JSON.parse(JSON.stringify(chat));
    const current = profile(chat);
    const g = current.pregnant;
    if (current.base.stage === '第三产程') {
      assert.equal(g.laborPhase, kinds.length ? '供养器官娩出' : '产后观察');
      assert.equal(current.children.length + (current.hatchingEggs ?? []).flatMap(e=>e.members).length, count);
      verifyThirdStage(chat,expected);
      return;
    }
    assert.equal(current.base.stage, '第二产程');
    const ids = g.fetuses.map(f=>f.embryoId);
    for (const o of g.nutrients) {
      assert.ok(o.embryoIds.every(id => ids.includes(id)));
      if (o.kind === 'yolk') assert.ok(o.embryoIds.length);
    }
  }
  assert.fail('第二产程未结束');
}

test('第三产程：共胎盘只排一次，未转卵保留胎盘', () => {
  const chat = setup(['胎生','胎生','胎转卵生'],270);
  const g = profile(chat).pregnant;
  const shared = organ(chat,1);
  shared.embryoIds = [1,2];
  g.nutrients = [shared,organ(chat,3)];
  fetus(chat,2).nutrientId = shared.id;
  fetus(chat,3).shellFate = 'live';
  for (const o of g.nutrients) o.position = {side:0,height:-3,face:'posterior'};
  reconcileNourishment(profile(chat));
  finishThirdStageCase(chat,['placenta','placenta']);
});

test('第三产程：合流与再分裂按最终实体核排出', () => {
  for (const split of [false,true]) {
    const chat = corePair();
    mixedEvent(chat,'joint_call',1,2);
    if (split) {
      pass(chat,24);
      mixedEvent(chat,'voluntary_separation',1);
    }
    finishThirdStageCase(chat,Array(split ? 2 : 1).fill('amorphous'));
  }
});

test('第三产程：纯卵生与卵胎生直接观察，不产生待排器官', () => {
  for (const type of ['卵生','卵胎生']) {
    const chat = setup([type],270);
    organ(chat,1).reserve = 0.9;
    finishThirdStageCase(chat,[]);
  }
});

test('第三产程：已转卵的胎盘与已孵出的卵膜均不再排出', () => {
  const converted = setup(['胎转卵生'], 140);
  Object.assign(fetus(converted,1), {shellFate:'candidate',shellReserve:0.95});
  pass(converted,24);
  assert.equal(organ(converted,1).kind,'yolk');
  finishThirdStageCase(converted,[]);
  const hatched = setup(['卵胎生'],270);
  Object.assign(organ(hatched,1), {state:'depleted',reserve:0});
  finishThirdStageCase(hatched,[]);
});

function registrationSource(chat, childIndex) {
  const context = resolveRegistryChildSource(chat, {motherName:'A', childIndex});
  assert.ok(context);
  return buildRegistrySourceChild(chat,context);
}

test('出生交接：旧档同龄重号、不同孕次与同次重号均匿名，只接受唯一同次手足', () => {
  const chat = setup(['胎生'],265);
  const children = profile(chat).children = [
    {birthEmbryoId:1,age:0,fetalMemories:[{who:2,kind:'fedBy',count:1}]},
    {birthEmbryoId:2,age:0,name:'前胎'},
  ];
  const source = () => (registrationSource(chat,0)).fetalMemories[0];
  assert.match(source(),/同胎手足/);
  children[0].birthPregnancy = 'now';
  children[1].birthPregnancy = 'old';
  assert.match(source(),/同胎手足/);
  children.push({birthEmbryoId:2,birthPregnancy:'now'});
  assert.match(source(),/同胎手足/);
  children[2].name = '小二';
  assert.match(source(),/同胎的小二/);
  children.push({...children[2],name:'重号'});
  assert.match(source(),/同胎手足/);
  delete children[0].fetalMemories;
  assert.ok(!('fetalMemories' in registrationSource(chat,0)));
});

test('出生交接：本次出生不得把前次未解析的内胎指向新宿主', () => {
  const chat = setup(['胎生'],270);
  profile(chat).children = [{id:'old',birthPregnancy:'prior',birthEmbryoId:2,nestedInEmbryoId:1}];
  birth(chat);
  assert.ok(!profile(chat).children[0].nestedInChildId);
});

function deliveredEggs(provider = null) {
  const chat = setup(['胎生','卵生','卵生','卵生'],270);
  Math.random = createSeededRandom('hatching');
  for (const id of [2,3,4]) {
    fetus(chat,id).sacId = id === 4 ? 61 : 60;
    if (provider && id !== 4) fetus(chat,id).provider = provider;
    fetus(chat,id).fathers = '父'+id;
    fetus(chat,id).memories = [{who:1,kind:'fedBy',count:2,lastAt:0}];
    organ(chat,id).reserve = 0.9;
    organ(chat,id).integrity = 0.9;
  }
  reconcileNourishment(profile(chat));
  birth(chat);
  assert.equal(profile(chat).hatchingEggs.length,2);
  return JSON.parse(JSON.stringify(chat));
}

test('逐蛋孵化：同壳、多枚与直生手足，破壳才可注册，跨界快进只算破壳后年龄', () => {
  const chat = deliveredEggs();
  const fast = structuredClone(chat);
  // 人类 56 天；四胎把母体恢复拉长到 81 天，蛋不等她
  assert.ok(profile(chat).bio.recoveryDays > 56);
  const hours = 56 * 24;
  pass(chat,hours-1);
  assert.equal(profile(chat).children.length,1);
  assert.equal(profile(chat).hatchingEggs.length,2);
  pass(chat,1);
  const p = profile(chat);
  assert.equal(p.base.stage,'产后恢复');
  assert.equal(p.hatchingEggs,undefined);
  assert.match(JSON.stringify(p.notify),/2枚蛋已孵化/);
  assert.deepEqual(p.children.map(c=>c.birth.order),[1,2,3,4]);
  assert.equal(new Set(p.children.map(c=>c.id)).size,4);
  assert.equal(new Set(p.children.map(c=>c.birthPregnancy)).size,1);
  assert.equal(p.children[1].age,0);
  assert.equal(p.children[1].fathers,'父2');
  assert.equal(p.children[1].birth.form,'egg');
  assert.ok(registrationSource(chat,1).fetalMemories.length);
  pass(chat,24);
  pass(fast,hours+24);
  for (const state of [chat,fast]) {
    assert.equal(profile(state).children.length,4);
    assert.ok(Math.abs(profile(state).children[1].age-1/365)<1e-9);
  }
});

test('逐蛋孵化：跨年孵化、快照回滚、同壳手足命名与注册继承', () => {
  const chat = setup(['胎转卵生','卵生','卵生'],270);
  Math.random = createSeededRandom('hatch-year');
  for (const id of [1,2,3]) fetus(chat,id).race = '西方龙';
  fetus(chat,1).shellFate = 'egg';
  Object.assign(organ(chat,1),{kind:'yolk',shellStart:140});
  for (const id of [2,3]) {
    fetus(chat,id).sacId=72;
    fetus(chat,id).memories=[{who:5-id,kind:'sharedShell',count:1,lastAt:0}];
  }
  reconcileNourishment(profile(chat));
  for (const id of [1,2,3]) Object.assign(organ(chat,id),{integrity:0.95,reserve:0.95});
  birth(chat);
  const days=profile(chat).hatchingEggs[0].hatchDays;
  assert.equal(days,392);
  const advance = day => {
    const r=applyToolCall(chat,{name:'bsPassedTime',arguments:{day}});
    assert.ok(r.applied,r.message);
  };
  advance(365);
  assert.equal(profile(chat).children.length,0);
  assert.equal(profile(chat).hatchingEggs.length,2);
  const ctx={chat:[]};
  recordChatStateSnapshot(ctx,chat,{messageCount:0});
  advance(days-365);
  assert.equal(profile(chat).children.length,3);
  assert.equal(profile(chat).children[0].birth.embryoType,'胎转卵生');
  assert.ok(profile(chat).children.every(c=>c.age===0 && c.birth.form==='egg'));
  const ids=profile(chat).children.map(c=>c.id);
  recordChatStateSnapshot(ctx,chat,{messageCount:0});
  chat.snapshots=JSON.parse(JSON.stringify(chat.snapshots));
  restoreChatStateFromSnapshot(chat,chat.snapshots[0]);
  assert.equal(profile(chat).children.length,0);
  assert.equal(profile(chat).hatchingEggs.length,2);
  advance(days-365+30);
  assert.equal(profile(chat).children.length,3);
  assert.ok(profile(chat).children.every(c=>Math.abs(c.age-30/365)<1e-9));
  restoreChatStateFromSnapshot(chat,chat.snapshots[1]);
  advance(365);
  assert.equal(profile(chat).hatchingEggs,undefined);
  assert.deepEqual(profile(chat).children.map(c=>c.id),ids);
  assert.ok(profile(chat).children.every(c=>Math.abs(c.age-1)<1e-9));
  chat.characters['小羽']={profile:{base:{}}};
  applyRegistryChildInheritance(chat,'小羽',{motherName:'A',childIndex:1});
  assert.equal(profile(chat).children[1].registeredAs,'小羽');
  assert.match(registrationSource(chat,2).fetalMemories[0],/同胎的小羽/);
});

test('逐蛋孵化：同聊两位母体各算各的，代孕子女破壳后才转交且不重复', () => {
  const chat=deliveredEggs('B');
  const other=deliveredEggs();
  chat.characters.B={...other.characters.A,name:'B'};
  const b=()=>chat.characters.B.profile;
  for (const egg of b().hatchingEggs) egg.hatchDays=63;
  assert.equal(b().children.length,1);
  pass(chat,56*24);
  assert.equal(profile(chat).children.length,2);
  assert.equal(b().children.length,3);
  assert.equal(b().hatchingEggs.length,2);
  const moved=b().children.slice(1).map(c=>c.id);
  pass(chat,37*24);
  assert.equal(profile(chat).children.length,2);
  assert.equal(b().hatchingEggs,undefined);
  assert.equal(b().children.length,6);
  assert.deepEqual(b().children.slice(1,3).map(c=>c.id),moved);
  assert.ok(b().children.slice(1,3).every(c=>Math.abs(c.age-37/365)<1e-9));
  assert.ok(b().children.slice(3).every(c=>Math.abs(c.age-30/365)<1e-9));
});

test('逐蛋孵化：手动结束恢复不催熟也不丢蛋；旧交接单没有子女快照仍能还原孕日和记忆', () => {
  const chat = deliveredEggs();
  for (const egg of profile(chat).hatchingEggs) for (const m of egg.members) delete m.childRecord;
  const eggs = structuredClone(profile(chat).hatchingEggs);
  const result = applyToolCall(chat,{name:'bsSetMenstrualPhases',arguments:{female:'A',stage:'月经期'}});
  assert.ok(result.applied,result.message);
  assert.equal(profile(chat).children.length,1);
  assert.deepEqual(profile(chat).hatchingEggs,eggs);
  pass(chat,56*24);
  assert.equal(profile(chat).children[1].birth.gestationDays,270);
  assert.equal(profile(chat).children[1].fetalMemories[0].who,1);
  assert.equal(profile(chat).children.length,4);
});

test('出生交接：混合手术产保留同壳两胎、个体记忆、出生顺位与注册材料', () => {
  let chat = setup(['胎生','卵生','卵生','不定型','卵胎生','胎转卵生'],270);
  Math.random = createSeededRandom('registry-mixed');
  for (const f of profile(chat).pregnant.fetuses) {
    delete f.sacId;
    f.memories = [{who:1,kind:'sharedShell',count:1,lastAt:0}];
    f.fathers = '父' + f.embryoId;
  }
  fetus(chat,1).memories = [{who:4,kind:'fedBy',count:2,lastAt:0}];
  fetus(chat,1).affinity = 17;
  fetus(chat,6).shellFate = 'live';
  for (const id of [2,3]) {
    fetus(chat,id).sacId = 60;
    fetus(chat,id).memories[0].who = 5-id;
    fetus(chat,id).weight = id/2;
    organ(chat,id).reserve = id/4;
  }
  reconcileNourishment(profile(chat));
  birth(chat);
  chat = JSON.parse(JSON.stringify(chat));
  const {children,hatchingEggs} = profile(chat);
  assert.deepEqual(children.map(c=>c.birthEmbryoId),[1,4,5,6]);
  assert.deepEqual(children.map(c=>c.birth.order),[1,4,5,6]);
  assert.equal(hatchingEggs.length,1);
  const [egg] = hatchingEggs;
  assert.equal(egg.sacId,60);
  assert.equal(egg.birthPregnancy,children[0].birthPregnancy);
  assert.equal(egg.mode,'surgical');
  assert.equal(egg.members.length,2);
  for (const m of egg.members) {
    assert.equal(m.ownDays,270);
    assert.equal(m.weight,m.embryoId/2);
    assert.equal(m.reserve,m.embryoId/4);
    assert.equal(m.memory[0].who,5-m.embryoId);
    assert.equal(m.fathers,'父'+m.embryoId);
  }
  assert.equal(resolveRegistryChildSource(chat,{motherName:'A',childIndex:4}),null);
  const before = registrationSource(chat,0);
  assert.match(before.fetalMemories[0],/同胎手足/);
  assert.equal(before.birthAffinity,17);
  assert.match(before.birth,/第 1 胎（共 6 胎）/);
  assert.ok(before.prenatalLog);
  chat.characters['小四'] = {profile:{base:{}}};
  applyRegistryChildInheritance(chat,'小四',{motherName:'A',childIndex:1});
  assert.equal(children[1].registeredAs,'小四');
  assert.equal(chat.characters['小四'].profile.base.race,children[1].race);
  assert.match((registrationSource(chat,0)).fetalMemories[0],/同胎的小四/);
  assert.match(before.fetalMemories[0],/同胎手足/);
  assert.equal(children[0].fetalMemories[0].who,4);
});

function canalCase(types, day = 280) {
  const chat = setup(types, day);
  const p = profile(chat);
  p.base.stage = '第二产程';
  Object.assign(p.pregnant, {laborPhase:'胎体娩出', laborBirthNumber:1, presentingEmbryoId:1, effectiveLaborHours:20});
  for (const f of p.pregnant.fetuses) {
    f.descentStage = 2;
    if (types.length > 1) f.sacId = 3;
    const o = organ(chat, f.embryoId);
    if (o.kind === 'yolk') Object.assign(o,{reserve:0.9,integrity:0.9});
    else o.position = {side:0,height:-3,face:'posterior'};
  }
  return chat;
}

function extract(chat) {
  const result = applyToolCall(chat,{name:'bsAssistFetalPosition',arguments:{female:'A',action:'extract'}});
  assert.ok(result.applied,result.message);
}

test('逐蛋孵化：先助产取出同壳双胎再手术，三胎共用孕次并保留原顺位', () => {
  const chat = canalCase(['卵生','卵生','胎生']);
  Math.random = createSeededRandom('mixed-extraction');
  delete fetus(chat,3).sacId;
  fetus(chat,3).descentStage=-1;
  extract(chat);
  assert.equal(profile(chat).base.stage,'第二产程');
  assert.equal(profile(chat).hatchingEggs.length,1);
  assert.equal(profile(chat).children.length,0);
  birth(chat);
  assert.equal(profile(chat).children.length,1);
  pass(chat,24);
  const result=verifyEggHatching(JSON.parse(JSON.stringify(chat)));
  assert.equal(result.registered,2);
});

test('逐蛋孵化：自然产同壳蛋从娩出那刻起算，恢复结束也照自己的时间破壳', () => {
  const chat = canalCase(['卵生','卵生']);
  Math.random = createSeededRandom('natural-hatch');
  pass(chat,0.5);
  assert.equal(profile(chat).base.stage,'第三产程');
  const [egg] = profile(chat).hatchingEggs;
  assert.ok(egg.laidAtMinute >= 0 && egg.laidAtMinute <= chat.minutesPassed);
  for (let i = 0; i < 24 && profile(chat).base.stage === '第三产程'; i++) pass(chat,1);
  assert.equal(profile(chat).base.stage,'产后恢复');
  assert.equal(profile(chat).children.length,0);
  assert.deepEqual(profile(chat).hatchingEggs,[egg]);
  const left = getEggHatchMinute(egg) - chat.minutesPassed;
  applyToolCall(chat,{name:'bsPassedTime',arguments:{minute:left-1}});
  assert.equal(profile(chat).children.length,0);
  applyToolCall(chat,{name:'bsPassedTime',arguments:{minute:1}});
  assert.equal(profile(chat).children.length,2);
  assert.equal(profile(chat).children[0].birth.mode,'natural');
});

test('产程边界：同壳双黄自然产、助产拉出及急产都保留完整蛋', () => {
  const original = canalCase(['卵生','卵生']);
  for (const method of ['natural','extract','rush']) {
    const chat = structuredClone(original);
    if (method === 'rush') profile(chat).base.uterinePressure = 150;
    if (method === 'extract') extract(chat);
    else pass(chat,method === 'rush' ? 1 : 0.5);
    const p = profile(chat);
    if (method === 'rush') assert.match(p.notify.secondly,/产程突然加速/);
    assert.equal(p.hatchingEggs?.length,1,method);
    assert.deepEqual(p.hatchingEggs[0].members.map(m=>m.embryoId),[1,2]);
    assert.ok(p.hatchingEggs[0].amnionDurability > 0);
    assert.equal(p.children.length,0);
    assert.notEqual(p.visualCue?.type,'rupture');
  }
});

test('产程边界：助产按实际壳膜交接，未转卵与胎生仍破水', () => {
  for (const form of ['egg','converted','immature','lost','ruptured','ovovivi','live','placenta']) {
    const type = {converted:'胎转卵生',live:'胎转卵生',placenta:'胎生',ovovivi:'卵胎生'}[form] || '卵生';
    const chat = canalCase([type],form === 'immature' ? 150 : 280);
    if (form === 'converted') {
      fetus(chat,1).shellFate = 'egg';
      Object.assign(organ(chat,1),{kind:'yolk',reserve:0.9,integrity:0.9,shellStart:140});
    }
    if (form === 'live') fetus(chat,1).shellFate = 'live';
    if (form === 'lost') organ(chat,1).integrity = 0;
    if (form === 'ruptured') fetus(chat,1).amnionDurability = 0;
    extract(chat);
    const p = profile(chat);
    const egg = ['egg','converted','lost'].includes(form);
    assert.equal(p.hatchingEggs?.length ?? 0, egg ? 1 : 0, form);
    assert.equal(p.children.length, egg ? 0 : 1, form);
    assert.equal(p.visualCue?.type === 'rupture',['live','placenta'].includes(form),form);
    if (['immature','ovovivi'].includes(form)) assert.equal(p.children[0].birth.membrane,true,form);
    if (form === 'ruptured') assert.equal(p.children[0].birth.form,'hatchling');
  }
});

test('产程边界：完全前置胎盘或扎根核禁止自然同步，手术产仍可执行', () => {
  for (const type of ['胎生','不定型']) for (const stage of ['临产期','产兆前驱','第一产程','第二产程']) {
    for (const realisticLabor of [false,true]) {
      const chat = setup([type],270);
      const p = profile(chat);
      p.base.stage = stage;
      p.immune.realisticLabor = realisticLabor;
      organ(chat,1).position = {side:0,height:0,face:'posterior'};
      assert.ok(getCervixBlockingOrgan(p.pregnant));
      // 先让工具入口补齐旧档的胎囊、胎位和孕前经历元数据。
      applyToolCall(chat,{name:'bsChildbirth',arguments:{}});
      const before = structuredClone(profile(chat));
      const result = applyToolCall(chat,{name:'bsChildbirth',arguments:{female:'A',mode:'natural'}});
      assert.equal(result.applied,false,type+stage);
      assert.match(result.message,/手术产/);
      assert.deepEqual(profile(chat),before);
      birth(chat);
      assert.equal(profile(chat).children[0].birth.mode,'surgical');
    }
  }
});

test('产程边界：部分前置、游离核和已剥离器官不拦自然同步', () => {
  for (const kind of ['partial','free','detached']) {
    const chat = setup([kind === 'free' ? '不定型' : '胎生'],270);
    const o = organ(chat,1);
    o.position = {side:kind === 'partial'?1:0,height:0,face:kind === 'free'?'cavity':'posterior'};
    if (kind === 'detached') o.state='detached';
    const r = applyToolCall(chat,{name:'bsChildbirth',arguments:{female:'A',mode:'natural'}});
    assert.ok(r.applied,r.message);
    assert.equal(profile(chat).children[0].birth.mode,'natural');
  }
});

test('产程边界：前驱可保胎，正式三产程拒绝新增或续药，允许停药与复方其他效果', t => {
  setDrugCatalogProvider(()=>[...DEFAULT_DRUG_CATALOG,{name:'复方',effects:[{effect:'amnion'},{effect:'regulate'}]}]);
  t.after(()=>setDrugCatalogProvider(null));
  const use = (chat,drug='保胎药',stop=false) => applyToolCall(chat,{name:'bsReproductiveIntervention',arguments:{female:'A',drug,stop}});
  for (const stage of ['第一产程','第二产程','第三产程']) {
    const chat = setup(['胎生'],270);
    profile(chat).base.stage = '产兆前驱';
    assert.ok(use(chat).applied);
    profile(chat).base.stage = stage;
    const before = structuredClone(profile(chat).base.reproEffects);
    const result = use(chat);
    assert.equal(result.applied,false,stage);
    assert.match(result.message,/产程/);
    assert.deepEqual(profile(chat).base.reproEffects,before);
    assert.ok(use(chat,'保胎药',true).applied);
    assert.equal(use(chat).applied,false);
    assert.ok(use(chat,'复方').applied);
    assert.deepEqual(profile(chat).base.reproEffects.map(e=>e.effect),['regulate']);
  }
});

test('叙事体验：共生核反哺、求援和复凝的通知按实际结算区分，只播一次', () => {
  for (const [health, integrity, pattern] of [[45,0,/分出.*生机/],[20,0,/求援/],[18,0,/求援/],[50,0.199,/重新凝聚/],[50,0.95,/共鸣/]]) {
    const chat = setup(['不定型']);
    organ(chat,1).integrity = integrity;
    fetus(chat,1).health = health;
    const r = applyToolCall(chat,{name:'bsAssistFetalPosition',arguments:{female:'A',action:'knock',fetusIndex:0}});
    assert.ok(r.applied,r.message);
    assert.match(r.message,pattern);
    assert.match(profile(chat).notify.secondly,pattern);
    if (health <= 20) {
      assert.equal(organ(chat,1).integrity,0);
      assert.equal(fetus(chat,1).health,health);
    }
    assert.match(updateNarrativeCues(chat,1).join(''),pattern);
    assert.doesNotMatch(updateNarrativeCues(chat,2).join(''),pattern);
  }
});

test('叙事体验：前驱让路保留产兆原文，区分宫颈口完全堵塞与偏侧扎根', () => {
  for (const [roll,side,pattern] of [[0,0,/让开/],[0.99,0,/仍.*堵住宫颈口/],[0.99,1,/宫颈口旁/]]) {
    const chat = setup(['不定型'],270);
    Object.assign(profile(chat).base,{stage:'临产期',uterinePressure:100});
    Object.assign(organ(chat,1),{integrity:1,position:{side,height:0,face:'posterior'}});
    Math.random=()=>roll;
    pass(chat,1); // 初次超压先警告
    pass(chat,1);
    assert.equal(profile(chat).base.stage,'产兆前驱');
    assert.match(profile(chat).notify.secondly,/分娩前兆/);
    assert.match(profile(chat).notify.secondly,pattern);
    assert.equal(Boolean(getCervixBlockingOrgan(profile(chat).pregnant)),roll>0 && !side);
    assert.match(updateNarrativeCues(chat,1).join(''),pattern);
    assert.doesNotMatch(updateNarrativeCues(chat,2).join(''),/让开|仍.*堵住宫颈口|宫颈口旁/);
  }
});

test('叙事体验：未知孕的让路只传体感，已判定的共生核再次进入前驱不重播', () => {
  const chat=setup(['不定型'],270);
  Object.assign(profile(chat).base,{stage:'临产期',uterinePressure:100});
  delete profile(chat).pregnant.prenatalCare;
  delete profile(chat).belief;
  Object.assign(organ(chat,1),{integrity:1,position:{side:0,height:0,face:'posterior'}});
  Math.random=()=>0;
  pass(chat,1);
  pass(chat,1);
  assert.match(profile(chat).notify.secondly,/让开/);
  const text = updateNarrativeCues(chat,1).join('');
  assert.match(text,/像有什么松开/);
  assert.doesNotMatch(text,/共生核/);
  assert.equal(organ(chat,1).yieldChecked,true);
  profile(chat).base.stage='临产期';
  organ(chat,1).position={side:0,height:0,face:'posterior'};
  const debug=applyToolCall(chat,{name:'bsDebugSetProdromal',arguments:{female:'A'}});
  assert.ok(debug.applied,debug.message);
  assert.doesNotMatch(profile(chat).notify.secondly,/让开|仍.*堵住/);
  assert.ok(getCervixBlockingOrgan(profile(chat).pregnant));
});
