import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { createDefaultFemaleState, createEmptyChatState, getChatState, getSettings, recordChatStateSnapshot } from '../scripts/state.js';
import { applyToolCall } from '../scripts/tools.js';
import { describeEggCare, describeEggStatus, hasEggTiming, isHatchableEgg, listRescueStates } from '../scripts/egg_incubation.js';

const ROOT = resolve(import.meta.dirname, '..');
const indexSrc = readFileSync(resolve(ROOT, 'index.js'), 'utf8');
const styleSrc = readFileSync(resolve(ROOT, 'style.css'), 'utf8');

function makeMockCtx(chatState) {
  const ctx = {
    chatId: 'egg-ui-test-chat',
    chat: [{ mes: 'story', is_user: false }],
    extensionSettings: {
      bs_biotracker: {
        enabled: true,
        chatStates: { 'egg-ui-test-chat': chatState },
      },
    },
    saveSettingsDebounced() { ctx.__saved += 1; },
    __saved: 0,
  };
  return ctx;
}

function makeMotherWithEggs(eggs) {
  const chatState = createEmptyChatState();
  const mother = createDefaultFemaleState('烬羽');
  mother.initialized = true;
  mother.profile.base.stage = '产后恢复';
  mother.profile.base.race = '冢雉族';
  mother.profile.hatchingEggs = eggs;
  chatState.characters['烬羽'] = mother;
  return chatState;
}

// Extract the exact renderHatchingEggActions & renderHatchingEggs & applyManualEggAction functions from index.js
// so unit tests verify the real production implementation directly without duplicating logic.
function loadEggUiHelpers() {
  const start = indexSrc.indexOf('function renderHatchingEggActions(');
  const end = indexSrc.indexOf('function renderTrackExperience(');
  assert.ok(start > 0 && end > start, 'Could not locate egg UI helpers in index.js');
  const snippet = indexSrc.slice(start, end);
  const escapeHtml = (v) => String(v ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  const renderTrackTitle = (t, b) => `${t} ${b}`;
  const factory = new Function(
    'escapeHtml', 'renderTrackTitle', 'getSettings', 'getChatState', 'applyToolCall',
    'recordChatStateSnapshot', 'saveSettings', 'renderStatusPanel', 'renderFullStatePage', 'updateMainFlowPrompt',
    `${snippet}\nreturn { renderHatchingEggActions, renderHatchingEggs, applyManualEggAction };`,
  );
  return { factory };
}

function buildEggView(egg, now = 0) {
  const members = Array.isArray(egg?.members) ? egg.members : [];
  const races = [...new Set(members.map((m) => String(m?.race || '').trim()).filter(Boolean))];
  const status = describeEggStatus(egg, now);
  const id = typeof egg?.id === 'string' && egg.id.trim() ? egg.id.trim() : null;
  const breach = Boolean(egg?.breach && id && isHatchableEgg(egg) && hasEggTiming(egg));
  const rescueStates = breach ? listRescueStates(egg, now) : [];
  return { id, count: members.length, races, timing: hasEggTiming(egg) ? `${describeEggCare(egg)} · ${status}` : status, breach, rescueStates };
}

test('renderHatchingEggs shows rescue/decline buttons ONLY for breached eggs with id, hiding rescue for inCare fetuses', () => {
  const { factory } = loadEggUiHelpers();
  const { renderHatchingEggs } = factory(
    (v) => String(v ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;'),
    (t, b) => `${t} ${b}`,
    getSettings, getChatState, applyToolCall, recordChatStateSnapshot, () => {}, () => {}, () => {}, () => {},
  );

  const normalEgg = {
    id: 'egg-ok', laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 20, hatchDays: 84,
    shellIntegrity: 0.9, membrane: 0.9, care: { site: 'environment', holder: null, heat: null },
    members: [{ embryoId: 1, race: '冢雉族', health: 80, reserve: 0.8 }],
  };
  const breachedNoId = {
    laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 60, hatchDays: 84,
    shellIntegrity: 0.01, membrane: 0, breach: true,
    members: [{ embryoId: 2, race: '冢雉族', health: 50, reserve: 0.78 }],
  };
  const breachedMixed = {
    id: 'egg-breach-1', laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 60, hatchDays: 84,
    shellIntegrity: 0.01, membrane: 0, breach: true,
    members: [
      { embryoId: 5, race: '冢雉族', health: 50, reserve: 0.78 },
      { embryoId: 6, race: '冢雉族', health: 0, reserve: 0, rescue: { settledAt: 0, gained: 0 } },
    ],
  };

  const htmlNormal = renderHatchingEggs([buildEggView(normalEgg), buildEggView(breachedNoId)]);
  assert.doesNotMatch(htmlNormal, /data-egg-action=/, 'Unbreached and id-less eggs must not render action buttons');

  const htmlBreached = renderHatchingEggs([buildEggView(breachedMixed)]);
  assert.match(htmlBreached, /data-egg-action="rescue"[^>]*data-egg-id="egg-breach-1"[^>]*data-egg-member="5"/);
  assert.match(htmlBreached, /data-egg-action="decline"[^>]*data-egg-id="egg-breach-1"[^>]*data-egg-member="5"/);
  assert.doesNotMatch(htmlBreached, /data-egg-action="rescue"[^>]*data-egg-member="6"/, 'Fetus already inCare must not show rescue button');
  assert.match(htmlBreached, /data-egg-action="decline"[^>]*data-egg-id="egg-breach-1"[^>]*data-egg-member="6"/);
});

test('applyManualEggAction executes rescue via bsIncubateEgg, saves snapshot, and hides rescue on rerender', () => {
  const { factory } = loadEggUiHelpers();
  let renders = 0;
  let promptUpdates = 0;
  const toasts = [];
  const origToastr = globalThis.toastr;
  globalThis.toastr = { success: (m) => toasts.push(['success', m]), warning: (m) => toasts.push(['warning', m]) };
  try {
    const egg = {
      id: 'egg-r1', laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 70, hatchDays: 100,
      shellIntegrity: 0.01, membrane: 0, breach: true,
      members: [{ embryoId: 5, race: '龟族', health: 50, reserve: 0.78 }],
    };
    const chatState = makeMotherWithEggs([egg]);
    const ctx = makeMockCtx(chatState);
    const { applyManualEggAction, renderHatchingEggs } = factory(
      (v) => String(v ?? ''), (t, b) => `${t} ${b}`,
      getSettings, getChatState, applyToolCall, recordChatStateSnapshot,
      (c) => c.saveSettingsDebounced(), () => { renders += 1; }, () => {}, () => { promptUpdates += 1; },
    );

    const res = applyManualEggAction(ctx, { eggId: 'egg-r1', action: 'rescue', memberId: 5 });
    assert.equal(res.applied, true);
    const updatedEgg = chatState.characters['烬羽'].profile.hatchingEggs[0];
    assert.ok(updatedEgg.members[0].rescue, 'Member should now be in rescue care');
    assert.equal(chatState.snapshots.at(-1)?.reason, 'manual_egg_rescue', 'Snapshot must be recorded with manual_egg_rescue');
    assert.ok(ctx.__saved >= 1);
    assert.equal(renders, 1);
    assert.equal(promptUpdates, 1);
    assert.equal(toasts.at(-1)?.[0], 'success');

    // Rerendering must no longer show rescue button for fetus 5
    const afterHtml = renderHatchingEggs([buildEggView(updatedEgg)]);
    assert.doesNotMatch(afterHtml, /data-egg-action="rescue"/);

    // Repeating rescue fails gracefully and surfaces reason without adding another snapshot
    const snapsBefore = chatState.snapshots.length;
    const feedbackNode = { textContent: '', hidden: true };
    const dup = applyManualEggAction(ctx, { eggId: 'egg-r1', action: 'rescue', memberId: 5, feedbackNode });
    assert.equal(dup.applied, false);
    assert.equal(feedbackNode.hidden, false);
    assert.ok(feedbackNode.textContent.includes('已经在保育'), `Expected clear skip reason, got: ${feedbackNode.textContent}`);
    assert.equal(chatState.snapshots.length, snapsBefore);
    assert.equal(toasts.at(-1)?.[0], 'warning');
  } finally {
    globalThis.toastr = origToastr;
  }
});

test('applyManualEggAction requires confirmation for decline, cancels cleanly, and records snapshot when confirmed', () => {
  const { factory } = loadEggUiHelpers();
  const origConfirm = globalThis.confirm;
  const origToastr = globalThis.toastr;
  globalThis.toastr = { success() {}, warning() {} };
  try {
    const egg = {
      id: 'egg-d1', laidAtMinute: 0, settledAtMinute: 0, incubatedDays: 70, hatchDays: 100,
      shellIntegrity: 0.01, membrane: 0, breach: true,
      members: [{ embryoId: 9, race: '龟族', health: 30, reserve: 0.4 }],
    };
    const chatState = makeMotherWithEggs([egg]);
    const ctx = makeMockCtx(chatState);
    const { applyManualEggAction } = factory(
      (v) => String(v ?? ''), (t, b) => `${t} ${b}`,
      getSettings, getChatState, applyToolCall, recordChatStateSnapshot,
      (c) => c.saveSettingsDebounced(), () => {}, () => {}, () => {},
    );

    let confirmCount = 0;
    globalThis.confirm = () => { confirmCount += 1; return false; };
    const cancelled = applyManualEggAction(ctx, { eggId: 'egg-d1', action: 'decline', memberId: 9 });
    assert.equal(confirmCount, 1);
    assert.equal(cancelled.applied, false);
    assert.equal(cancelled.cancelled, true);
    assert.equal(chatState.characters['烬羽'].profile.hatchingEggs.length, 1, 'Cancelled decline must not remove egg');
    assert.equal(chatState.snapshots.length, 0, 'Cancelled decline must not record snapshot');

    globalThis.confirm = () => { confirmCount += 1; return true; };
    const confirmed = applyManualEggAction(ctx, { eggId: 'egg-d1', action: 'decline', memberId: 9 });
    assert.equal(confirmCount, 2);
    assert.equal(confirmed.applied, true);
    assert.equal(chatState.characters['烬羽'].profile.hatchingEggs, undefined, 'Confirmed decline removes empty egg');
    assert.equal(chatState.characters['烬羽'].profile.lostEggs?.length, 1, 'Declined member logged to lostEggs');
    assert.equal(chatState.snapshots.at(-1)?.reason, 'manual_egg_decline', 'Snapshot must be recorded with manual_egg_decline');
  } finally {
    globalThis.confirm = origConfirm;
    globalThis.toastr = origToastr;
  }
});

test('style.css keeps drug row Delete button inline (width: auto) instead of full-width mobile menu_button', () => {
  const headBtnIdx = styleSrc.indexOf('#bs-biotracker-settings .bs-bt-drug-row__head > .menu_button');
  const genericBtnIdx = styleSrc.indexOf('#bs-biotracker-settings .bs-bt-drug-row .menu_button');
  assert.ok(headBtnIdx > 0, 'Missing explicit .bs-bt-drug-row__head > .menu_button rule');
  assert.ok(headBtnIdx > genericBtnIdx, '.bs-bt-drug-row__head > .menu_button must come after generic .bs-bt-drug-row .menu_button');
  const ruleBlock = styleSrc.slice(headBtnIdx, styleSrc.indexOf('}', headBtnIdx) + 1);
  assert.match(ruleBlock, /width:\s*auto/);
  assert.match(ruleBlock, /flex:\s*0 0 auto/);
  assert.match(ruleBlock, /white-space:\s*nowrap/);
});
