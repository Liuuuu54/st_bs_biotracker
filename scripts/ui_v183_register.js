// v1.8.3 §6.2 共用四页注册（注册、着衣、日记、技能）的状态、草稿隔离与双身份原子校验。

import {
  getFrameLabel,
  getMuscleLabel,
  normalizePhysique,
  PHYSIQUE_LABELS,
  readSharedBodyBaseline,
  resolveDefaultMoodEnabled,
  resolvePersonIdentity,
} from './ui_v183_adapter.js';

export const REGISTER_TABS_V183 = Object.freeze(['registry', 'outfit', 'diary', 'skills']);
export const REGISTER_ROLES = Object.freeze(['egg', 'sire', 'dual']);

export const REGISTER_ROLE_LABELS = Object.freeze({
  egg: '卵方',
  sire: '精方',
  dual: '双身份',
});

/**
 * 旧入口（inference / sire）自动回到共用「注册」页；关闭的扩展系统标签自动回退到「注册」。
 */
export function normalizeRegisterTabV183(tab, extensionSystems = { wardrobe: true, diary: true, skill: true }) {
  const requested = String(tab || 'registry').trim();
  if (requested === 'inference' || requested === 'sire') return 'registry';
  if (requested === 'outfit' && !extensionSystems.wardrobe) return 'registry';
  if (requested === 'diary' && !extensionSystems.diary) return 'registry';
  if (requested === 'skills' && !extensionSystems.skill) return 'registry';
  return REGISTER_TABS_V183.includes(requested) ? requested : 'registry';
}

export function normalizeRegisterRole(role) {
  const key = String(role || 'egg').trim();
  return REGISTER_ROLES.includes(key) ? key : 'egg';
}

/**
 * 判断当前名字对应的注册模式：
 * - new：尚未注册，新建所选身份
 * - supplement-sire：已有卵方，补登精方身份（保留既有共用资料）
 * - supplement-egg：已有精方，补登卵方身份（保留既有共用资料）
 * - existing：目标身份均已注册（更新/重注册）
 */
export function detectRegistrationMode(chatState, targetName, selectedRole = 'egg') {
  const name = String(targetName || '').trim();
  const role = normalizeRegisterRole(selectedRole);
  if (!name) {
    return { mode: 'new', role, needsEgg: role !== 'sire', needsSire: role !== 'egg', banner: '' };
  }
  const identity = resolvePersonIdentity(chatState, name);
  const wantEgg = role === 'egg' || role === 'dual';
  const wantSire = role === 'sire' || role === 'dual';

  if (identity.isPureEgg && wantSire) {
    const body = readSharedBodyBaseline(chatState, name);
    return {
      mode: 'supplement-sire',
      role,
      needsEgg: false,
      needsSire: true,
      existingSide: 'egg',
      missingSide: 'sire',
      identity,
      sharedSummary: buildExistingSharedSummary(identity, body),
      banner: `为此角色补登精方身份：${name} 已有卵方档案，将保留既有共用资料、衣柜、日记、心情与成长记录，只新增精方一侧。`,
    };
  }
  if (identity.isPureSire && wantEgg) {
    const body = readSharedBodyBaseline(chatState, name);
    return {
      mode: 'supplement-egg',
      role,
      needsEgg: true,
      needsSire: false,
      existingSide: 'sire',
      missingSide: 'egg',
      identity,
      sharedSummary: buildExistingSharedSummary(identity, body),
      banner: `为此角色补登卵方身份：${name} 已有精方档案，将保留既有共用资料、衣柜、日记、心情与成长记录，只新增卵方一侧。`,
    };
  }
  if ((identity.isDual) || (identity.isPureEgg && role === 'egg') || (identity.isPureSire && role === 'sire')) {
    const body = readSharedBodyBaseline(chatState, name);
    return {
      mode: 'existing',
      role,
      needsEgg: wantEgg,
      needsSire: wantSire,
      existingSide: identity.isDual ? 'dual' : (identity.hasEgg ? 'egg' : 'sire'),
      missingSide: null,
      identity,
      sharedSummary: buildExistingSharedSummary(identity, body),
      banner: '',
    };
  }
  return {
    mode: 'new',
    role,
    needsEgg: wantEgg,
    needsSire: wantSire,
    existingSide: null,
    missingSide: null,
    identity,
    sharedSummary: null,
    banner: '',
  };
}

function buildExistingSharedSummary(identity, body) {
  const base = identity?.sharedBase || {};
  return {
    race: String(base.race || '人类'),
    physique: PHYSIQUE_LABELS[body.physique] || '女体格',
    frame: `${getFrameLabel(body.frame)}（${body.frame}）`,
    muscle: `${getMuscleLabel(body.muscle)}（${body.muscle}）`,
    build: body.build,
    bust: body.bust,
    hip: body.hip,
  };
}

/**
 * 注册页草稿存储：按 (chatKey, personKey) 隔离，同人切换卵方/精方/双身份时保留草稿；
 * 换人或换聊天时互不串用。
 */
export function createRegisterDraftStore() {
  const store = new Map();
  const makeKey = (chatKey, personName) => `${String(chatKey || '')}\u0001${String(personName || '').trim()}`;

  return {
    save(chatKey, personName, draft) {
      const key = makeKey(chatKey, personName);
      if (!String(personName || '').trim()) return;
      store.set(key, structuredClone(draft));
    },
    load(chatKey, personName) {
      const key = makeKey(chatKey, personName);
      const hit = store.get(key);
      return hit ? structuredClone(hit) : null;
    },
    clearPerson(chatKey, personName) {
      store.delete(makeKey(chatKey, personName));
    },
    clearChat(chatKey) {
      const prefix = `${String(chatKey || '')}\u0001`;
      for (const key of store.keys()) {
        if (key.startsWith(prefix)) store.delete(key);
      }
    },
    clearAll() {
      store.clear();
    },
    size() {
      return store.size;
    },
  };
}

/**
 * 读取显式数值覆写（严格区分 null = 未指定/交给模型 与 0 = 明确指定 0）。
 */
export function parseOptionalOverrideNumber(rawValue, { enabled = true, min = 0, max = 100 } = {}) {
  if (!enabled) return null;
  if (rawValue === null || rawValue === undefined || rawValue === '') return null;
  const num = Number(rawValue);
  if (!Number.isFinite(num)) return null;
  return Math.max(min, Math.min(max, num));
}

/**
 * 按当前选中的生殖身份（egg / sire / dual）过滤并验证待送出资料：
 * - 隐藏字段不阻挡送出、不写入
 * - 双身份时两侧验证全数通过才允许建档，避免只建一半
 * - 明确指定 0 必须保留，未指定维持 null
 */
export function validateAndBuildRegisterPayload(formState = {}, { chatState = null, ctx = null } = {}) {
  const role = normalizeRegisterRole(formState.role);
  const targetName = String(formState.targetName || '').trim();
  const rawTargetName = String(formState.rawTargetName ?? targetName).trim();
  if (!targetName) {
    return { ok: false, error: '请先输入要注册的角色名。', payload: null };
  }

  const regMode = detectRegistrationMode(chatState, targetName, role);
  const includeEgg = regMode.needsEgg;
  const includeSire = regMode.needsSire;

  // 仅校验当前身份适用栏位
  if (includeEgg && formState.specialFetus?.error) {
    return { ok: false, error: formState.specialFetus.error, payload: null };
  }
  if (includeEgg) {
    if (formState.laborSpeedMultiplier !== null && formState.laborSpeedMultiplier !== undefined) {
      const val = Number(formState.laborSpeedMultiplier);
      if (!Number.isFinite(val) || val < 0 || val > 24) {
        return { ok: false, error: '分娩与恢复倍率须在 0～24 之间。', payload: null };
      }
    }
  }
  const rawSpeed = formState.needSpeedMultiplier;
  const needSpeedMultiplier = rawSpeed == null || String(rawSpeed).trim() === '' ? null : Number(rawSpeed);
  if (needSpeedMultiplier !== null && (!Number.isFinite(needSpeedMultiplier) || needSpeedMultiplier < 0 || needSpeedMultiplier > 10)) {
    return { ok: false, error: '需求倍率须在 0～10 之间。', payload: null };
  }
  if (includeSire) {
    if (formState.spermQuality !== null && formState.spermQuality !== undefined) {
      const q = Number(formState.spermQuality);
      if (!Number.isFinite(q) || q < 0.25 || q > 4) {
        return { ok: false, error: '精子品质须在 0.25～4 之间。', payload: null };
      }
    }
    if (formState.swordOffset !== null && formState.swordOffset !== undefined) {
      const s = Number(formState.swordOffset);
      if (!Number.isFinite(s) || s < -2 || s > 2) {
        return { ok: false, error: '剑偏移须在 -2～+2 之间。', payload: null };
      }
    }
    if (formState.semenVolume !== null && formState.semenVolume !== undefined && formState.semenVolume !== '') {
      const v = Number(formState.semenVolume);
      if (![0.5, 1, 2, 4, 8].includes(v)) {
        return { ok: false, error: '精量倍率不合法。', payload: null };
      }
    }
  }

  // 共用体态覆写（null 代表交给模型；明确 0 必须保留）
  const bodyOverrides = {};
  const explicitPhysique = normalizePhysique(formState.physique, null);
  if (explicitPhysique) bodyOverrides.physique = explicitPhysique;
  for (const key of ['frame', 'muscle', 'build', 'bust', 'hip']) {
    const val = formState.bodyOverrides?.[key];
    if (val !== null && val !== undefined && Number.isFinite(Number(val))) {
      bodyOverrides[key] = Math.max(0, Math.min(100, Number(val)));
    }
  }
  if (includeEgg) {
    for (const [key, min, max] of [['allocationBias', -1, 1], ['bustGain', 0, 3], ['hipGain', 0, 2]]) {
      const val = formState.bodyOverrides?.[key];
      if (val !== null && val !== undefined && Number.isFinite(Number(val))) {
        bodyOverrides[key] = Math.max(min, Math.min(max, Number(val)));
      }
    }
  }

  // 共用常驻繁育心情开关与初始数值（按适用身份分列受孕/授孕意愿，未指定保持 null，0 保留）
  const moodEnabled = typeof formState.moodEnabled === 'boolean'
    ? formState.moodEnabled
    : resolveDefaultMoodEnabled(ctx, targetName, rawTargetName);

  const normalMoodOverrides = {};
  const moodAxes = ['mastery', 'autonomy', 'confidence'];
  if (role === 'egg' || role === 'dual') moodAxes.push('conceptionDesire');
  if (role === 'sire' || role === 'dual') moodAxes.push('impregnationDesire');
  for (const axis of moodAxes) {
    const val = formState.normalMoodOverrides?.[axis];
    if (val !== null && val !== undefined && Number.isFinite(Number(val))) {
      normalMoodOverrides[axis] = Math.round(Math.max(0, Math.min(100, Number(val))));
    }
  }

  const shared = {
    needSpeedMultiplier,
    targetName,
    rawTargetName,
    declaredRace: String(formState.declaredRace || '').trim() || '人类',
    customNotes: String(formState.customNotes || '').trim(),
    sourceChild: formState.sourceChild || null,
    sourceChildKey: String(formState.sourceChildKey || ''),
    birthday: formState.birthday || null,
    pouch: typeof formState.pouch === 'boolean' ? formState.pouch : null,
    initialCognitionRecords: Array.isArray(formState.initialCognitionRecords) ? formState.initialCognitionRecords : [],
    bodyOverrides: Object.keys(bodyOverrides).length > 0 ? bodyOverrides : null,
    moodEnabled,
    normalMoodOverrides: Object.keys(normalMoodOverrides).length > 0 ? normalMoodOverrides : null,
  };

  const eggPayload = includeEgg
    ? {
      ...shared,
      specialFetus: formState.specialFetus?.request || null,
      useGestationModifier: Boolean(formState.useGestationModifier),
      gestationModifierMultiplier: Number(formState.gestationModifierMultiplier ?? 1),
      gestationTargetDays: formState.gestationTargetDays ?? null,
      laborSpeedMultiplier: formState.laborSpeedMultiplier ?? null,
      sheathOffset: formState.sheathOffset ?? null,
      outletLayout: formState.outletLayout || null,
      spermStorage: formState.spermStorage || null,
      eggQuality: formState.eggQuality ?? null,
    }
    : null;

  const sirePayload = includeSire
    ? {
      ...shared,
      spermQuality: formState.spermQuality ?? null,
      swordOffset: formState.swordOffset ?? null,
      semenVolume: formState.semenVolume !== null && formState.semenVolume !== undefined && formState.semenVolume !== ''
        ? Number(formState.semenVolume)
        : null,
    }
    : null;

  return {
    ok: true,
    error: '',
    payload: {
      role,
      mode: regMode.mode,
      shared,
      egg: eggPayload,
      sire: sirePayload,
    },
  };
}
