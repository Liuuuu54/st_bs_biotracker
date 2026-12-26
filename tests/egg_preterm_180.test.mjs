// 早产蛋多孵、早孵幼体虚弱（1.8.0）
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { EGG_HATCH_DAYS, describeEggStatus, getEarlyHatchToll, getEggBreach, getEggHatchMinute, getFrailDaysLeft, startEggTiming } from '../scripts/egg_incubation.js';
import { getMergedRacePhysiologyProfile } from '../scripts/race_config.js';
import { getChatState, getSettings } from '../scripts/state.js';
import { buildMainFlowPrompt, buildTrackerPayload } from '../scripts/tracker.js';
import { applyToolCall, describeBirthRecord, setRoutineFetalEventsEnabled } from '../scripts/tools.js';

const DAY = 1440;
afterEach(() => setRoutineFetalEventsEnabled(true));
const member = (embryoId, ownDays, extra = {}) => ({ embryoId, race: '龟族', gender: '女', embryoType: '卵生', fathers: '父', health: 50, reserve: 0.78, ownDays, ...extra });
const lay = (members, extra = {}) => startEggTiming({ id: 'e1', birthPregnancy: 'p1', mode: 'natural', shellIntegrity: 1, membrane: 1, members, ...extra }, 0);
function world(...eggs) {
  setRoutineFetalEventsEnabled(false);
  const ctx = { chatId: 'preterm', chat: [{ is_user: false, name: 'N', mes: '旅途中。' }], characters: [], name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = getSettings(ctx);
  const chat = getChatState(ctx, settings);
  chat.characters.凛 = { name: '凛', initialized: true, profile: {
    base: { race: '人类', stage: '卵泡期', days: 0, age: 24, isHere: true, vitality: 100, vitalityLevel: 4, psyStress: 0, psyStressLevel: 4, uterinePressure: 0, eggs: 0, sperms: [] },
    pregnant: { pregnantDays: 0, effectivePregnantDays: 0, fetusesCount: 0, fetuses: [], prenatalCare: 'normal' },
    bio: { gestationSpeciesSpeed: 1, breedTolerance: 1, birthDifficulty: 1 }, belief: { pregnancyBelief: 'notPregnant' },
    experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {}, hatchingEggs: eggs } };
  return { chat, ctx, settings };
}
const P = (chat) => chat.characters.凛.profile;
const pass = (chat, days) => { const r = applyToolCall(chat, { name: 'bsPassedTime', arguments: { minute: Math.round(days * DAY) } }); assert.ok(r.applied, r.message); };

test('早产少待的天数照该族孕速补进孵期；足月与缺孕日的不变', () => {
  const base = EGG_HATCH_DAYS.龟族;
  const speed = getMergedRacePhysiologyProfile('龟族').gestationSpeciesSpeed;
  for (const days of [259, 280, 300, undefined]) {
    const egg = lay([member(1, days)]);
    assert.equal(egg.hatchDays, base);
    assert.ok(!('pretermDays' in egg));
  }
  const early = lay([member(1, 196)]);
  assert.equal(early.pretermDays, Math.round(63 / speed));
  assert.equal(early.hatchDays, base + early.pretermDays);
  assert.equal(getEggHatchMinute(early), early.hatchDays * DAY);
  assert.match(describeEggStatus(early, 0), new RegExp(`约剩 ${early.hatchDays} 天，早产，孵期加长 ${early.pretermDays} 天`));
  assert.deepEqual(startEggTiming({ ...early }, 0), early, '重新起算不会重复加');
});

test('各族最早交接（196 等效天）都不会补超过一次完整孕期', () => {
  for (const race of Object.keys(EGG_HATCH_DAYS).filter((name) => getMergedRacePhysiologyProfile(name))) {
    const { gestationSpeciesSpeed } = getMergedRacePhysiologyProfile(race);
    const { pretermDays = 0 } = lay([member(1, 196, { race })]);
    assert.ok(pretermDays >= 1 && pretermDays <= 280 / gestationSpeciesSpeed * 0.25, `${race} ${pretermDays}`);
  }
});

test('同壳照最慢的一胎；早产但壳膜完整的不会失守，孵满就是足期', () => {
  const egg = lay([member(1, 280), member(2, 220)]);
  assert.equal(egg.hatchDays, lay([member(2, 220)]).hatchDays);
  assert.equal(getEggBreach(egg), null);
  const { chat } = world(egg);
  pass(chat, EGG_HATCH_DAYS.龟族);
  assert.equal(P(chat).children.length, 0, '照足月天数还没好');
  pass(chat, egg.pretermDays);
  assert.equal(P(chat).children.length, 2);
  assert.ok(P(chat).children.every((child) => !child.birth.frailDays && !child.birth.hatchProgress));
});

test('早孵代价照缺的发育量：越早离壳越弱', () => {
  assert.deepEqual(getEarlyHatchToll(0.9, 100), { frailDays: 20, healthFactor: 0.8, weightFactor: 0.9 });
  assert.ok(getEarlyHatchToll(0.8, 100).frailDays > getEarlyHatchToll(0.9, 100).frailDays);
  assert.equal(getEarlyHatchToll(0.999, 14).frailDays, 1);
});

test('早孵的孩子：健康与体重打折，虚弱期送进两边提示词，追上后消失', () => {
  const { chat, ctx, settings } = world(lay([member(1, 280)], { shellIntegrity: 0.1 }));
  const plain = world(lay([member(1, 280)]));
  pass(plain.chat, 101);
  const at = getEggBreach(P(chat).hatchingEggs[0]).minute / DAY;
  pass(chat, at);
  const [child] = P(chat).children;
  const [normal] = P(plain.chat).children;
  const { frailDays, healthFactor } = getEarlyHatchToll(child.birth.hatchProgress, 101);
  assert.equal(child.birth.frailDays, frailDays);
  assert.ok(Math.abs(child.birth.healthRatio - normal.birth.healthRatio * healthFactor) < 0.011);
  assert.ok(Math.abs(child.birthWeightRatio - normal.birthWeightRatio * child.birth.hatchProgress) < 0.002);
  assert.match(P(chat).notify.secondly, new RegExp(`体弱，约要${frailDays}天才追得上`));
  assert.match(describeBirthRecord(child.birth), new RegExp(`虚弱期 ${frailDays} 天`));
  const seen = () => [JSON.stringify(buildTrackerPayload(ctx, settings, 'manual').existing_state), buildMainFlowPrompt(ctx, settings)];
  for (const text of seen()) assert.match(text, new RegExp(`体弱，要保暖、勤喂，约 ${frailDays} 天后追上`));
  pass(chat, 10);
  assert.equal(getFrailDaysLeft(P(chat).children[0]), frailDays - 10);
  pass(chat, frailDays - 10);
  assert.equal(getFrailDaysLeft(P(chat).children[0]), 0);
  for (const text of seen()) assert.doesNotMatch(text, /体弱，要保暖/);
});
