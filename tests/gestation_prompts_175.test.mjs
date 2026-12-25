import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, P, fetus, ovo } from './v175_gestation_samples.mjs';
import { getSettings, getChatState, createDefaultFemaleState } from '../scripts/state.js';
import { buildMainFlowPrompt, buildTrackerPayload, getTrackerToolDefinitions } from '../scripts/tracker.js';
import { projectNarrativeState } from '../scripts/prompts/rules.js';

function messages(sample) {
  const ctx = { chatId: 'pool-qa', chat: [{ is_user: false, name: 'N', mes: '旅途中。' }], characters: [],
    name1: 'U', name2: 'N', extensionSettings: {}, saveSettingsDebounced() {} };
  const settings = getSettings(ctx);
  const ch = createDefaultFemaleState('A');
  ch.initialized = true;
  getChatState(ctx, settings).characters.A = ch;
  Object.assign(ch.profile.base, sample.base);
  ch.profile.pregnant = sample.pregnant;
  const payload = buildTrackerPayload(ctx, settings, 'manual');
  return { tracking: payload.existing_state.A.profile.pregnant, story: buildMainFlowPrompt(ctx, settings),
    tools: getTrackerToolDefinitions(settings, payload.existing_state) };
}

test('混合分囊只向追踪送可见池状态，正文没有精确液量或追踪字段', () => {
  const p = P(setup([fetus(1, { fluidVolume: 776 }), ovo(2, { amnionDurability: 0 }),
    fetus(3, { fluidVolume: 220, amnionDurability: 0 }), fetus(4, { conceivedAtDays: 100, tags: ['superfetation'], fluidVolume: 1 })]));
  for (const o of p.pregnant.nutrients) if (o.kind === 'yolk') Object.assign(o, { state: 'depleted', reserve: 0 });
  const { tracking, story, tools } = messages(p);
  assert.equal(tracking.fetuses.length, 3);
  assert.match(tracking.fluidState, /第2胎宫内已孵.*第3胎羊水·已破水/);
  assert.doesNotMatch(tracking.fluidState, /第4胎|近乎无液/);
  assert.doesNotMatch(JSON.stringify(tracking), /fluidVolume|cervicalSeal/);
  assert.doesNotMatch(story, /fluidVolume|fluidState|cervicalSeal|已破即破水|independentCause/);
  const event = tools.find(t => t.name === 'bsReproductiveCare');
  assert.equal(event.input_schema.properties.independentCause.type, 'boolean');
  assert.ok(!event.input_schema.required?.includes('independentCause'));
});

test('主线直接投影不泄露滞留分级、封闭度、池存量或内部事件，不改存档', () => {
  const p = P(setup([fetus(1, { fluidVolume: 912 })]));
  p.afterbirthRound = { items: [{ type: 'eggMembrane' }] };
  Object.assign(p.pregnant, { afterbirth: [{ severity: 3 }], cervicalSeal: 45, uterineMilk: { ratios: {1:1} } });
  const out = projectNarrativeState({ A: { profile: p } });
  assert.doesNotMatch(JSON.stringify(out), /fluidVolume|cervicalSeal|afterbirth|uterineMilk/);
  assert.equal(p.pregnant.fetuses[0].fluidVolume, 912);
  assert.equal(p.pregnant.afterbirth.length, 1);
});
