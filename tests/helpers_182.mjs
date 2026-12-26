// 1.8.2 核心测试共用：最小的角色、聊天与推进工具
import assert from 'node:assert/strict';
import { normalizeCalendar } from '../scripts/calendar.js';
import { createEmptyChatState } from '../scripts/state.js';
import { reconcileNourishment } from '../scripts/nourishment.js';
import { getMergedRacePhysiologyProfile } from '../scripts/race_config.js';
import { applyToolCall } from '../scripts/tools.js';

export const DAY = 1440;
export const reload = (value) => JSON.parse(JSON.stringify(value));
export const near = (actual, expected, slack = 1e-6, note = '') => assert.ok(Math.abs(actual - expected) <= slack, `${note} ${actual} ≠ ${expected}`);
/** 一年一个月 yearDays 天，季节为 [开始日, 冷热] */
export const calendar = (seasons, { yearDays = 360, hour = 0 } = {}) => normalizeCalendar({ mode: 'custom', months: [yearDays], start: { year: 1, month: 1, day: 1, hour },
  seasons: seasons.map(([day, heat], index) => ({ name: `季${index}`, month: 1, day, heat })) });

export const person = (name, base = {}, profile = {}) => ({ name, initialized: true, profile: {
  base: { race: '人类', stage: '卵泡期', days: 0, age: 24, isHere: true, vitality: 100, vitalityLevel: 4, psyStress: 0, psyStressLevel: 4, uterinePressure: 0, eggs: 0, sperms: [], ...base },
  pregnant: { pregnantDays: 0, effectivePregnantDays: 0, fetusesCount: 0, fetuses: [], prenatalCare: 'normal' },
  bio: { gestationSpeciesSpeed: 1, breedTolerance: 1, birthDifficulty: 1 }, belief: { pregnancyBelief: 'notPregnant' },
  experience: {}, immune: { metabolism: true }, metabolism: {}, cooldown: {}, skills: [], talents: [], children: [], notify: {}, ...profile } });

/** 怀着 fetuses 的人；days 是等效孕日 */
export function carrier(name, days, fetuses, base = {}) {
  const item = person(name, { stage: days < 84 ? '孕早期' : days < 196 ? '孕中期' : '孕晚期', ...base }, { belief: { pregnancyBelief: 'convinced' } });
  item.profile.pregnant = { pregnantDays: days, effectivePregnantDays: days, fetusesCount: fetuses.length, prenatalCare: 'normal', pregnancyKey: `key-${name}`, fetuses };
  // 孕速照各胎的种族先对好，引擎才不会在第一次推进后才改
  item.profile.bio.gestationSpeciesSpeed = getMergedRacePhysiologyProfile(fetuses[0].race, fetuses[0].bloodline).gestationSpeciesSpeed;
  reconcileNourishment(item.profile);
  return item;
}
export const fetus = (embryoId, over = {}) => ({ embryoId, embryoType: '卵胎生', weight: 1, health: 50, amnionDurability: 100, conceivedAtDays: 0,
  race: '人鱼', fathers: '父', fatherRace: '人鱼', gender: '女', tags: [], fusionCheckedWith: [], tendencyAngle: 0, ...over });

export const member = (embryoId, over = {}) => ({ embryoId, race: '龟族', gender: '女', embryoType: '卵生', fathers: '父', health: 50, reserve: 0.78, ownDays: 280, ...over });
/** 直接放一颗已经在孵的蛋；进度 incubated 天、共 days 天 */
export const egg = (id, over = {}) => ({ id, birthPregnancy: `p-${id}`, mode: 'natural', shellIntegrity: 1, membrane: 1, members: [member(1, over.sexRoll === undefined ? {} : { sexRoll: over.sexRoll })],
  laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 0, hatchDays: 30, ...over, sexRoll: undefined });

export function chatWith(characters = [], extra = {}) {
  const chat = createEmptyChatState();
  for (const item of characters) chat.characters[item.name] = item;
  return Object.assign(chat, extra);
}
export const call = (chat, name, args) => applyToolCall(chat, { name, arguments: args });
export const ok = (chat, name, args) => { const result = call(chat, name, args); assert.ok(result.applied, result.message); return result; };
export const pass = (chat, minutes) => ok(chat, 'bsPassedTime', { minute: Math.round(minutes) });
export const profile = (chat, name) => chat.characters[name].profile;
export const eggOf = (chat, id) => Object.values(chat.characters).flatMap((item) => item.profile.hatchingEggs || []).find((item) => item.id === id);

/** 用不同步长推到 total 分钟；events 是 [分钟, (chat) => void]，每步之后读档一次。回传最后的聊天 */
export function runSteps(make, total, steps, events = [], order = null) {
  let chat = make();
  if (order) chat.characters = Object.fromEntries(order.map((name) => [name, chat.characters[name]]));
  const queue = [...events].sort((a, b) => a[0] - b[0]);
  for (let i = 0; chat.minutesPassed < total || queue.length; i += 1) {
    while (queue.length && queue[0][0] <= chat.minutesPassed) queue.shift()[1](chat);
    if (chat.minutesPassed >= total) break;
    pass(chat, Math.min(steps[i % steps.length], total - chat.minutesPassed, (queue[0]?.[0] ?? Infinity) - chat.minutesPassed));
    chat = reload(chat);
  }
  return chat;
}
