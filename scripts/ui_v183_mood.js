// v1.8.3 §7 / §8 繁育心情、双雷达图（常驻图＋单张情境图）与心情开关 UI 模块。
// 撤除 6×6 繁育推演与 stageProfiles 依赖；未知（null/undefined）与 0 严格区分；
// 心情关闭时隐藏雷达图，但保留本人日记、认知纪录与跨人怀孕认知。

import { collectCrossPersonViews, renderBeliefOverview, renderCrossPersonViewsSection, renderLastExamCard } from './cognition_view.js';
import { LABOR_STAGES, PREGNANCY_STAGES } from './stage_config.js';
import { getCharacterMoodEnabled, getCoreMoodAxesModule, getCoreMoodModule, getMoodViewShared, resolvePersonIdentity } from './ui_v183_adapter.js';

const coreMood = getCoreMoodModule();
const coreMoodAxes = getCoreMoodAxesModule();

export const NORMAL_AXIS_META = Object.freeze({
  mastery: Object.freeze({ key: 'mastery', label: '掌控', fullLabel: '生理掌控' }),
  conceptionDesire: Object.freeze({ key: 'conceptionDesire', label: '受孕意愿', fullLabel: '受孕意愿' }),
  impregnationDesire: Object.freeze({ key: 'impregnationDesire', label: '授孕意愿', fullLabel: '授孕意愿' }),
  autonomy: Object.freeze({ key: 'autonomy', label: '自主', fullLabel: '关系自主' }),
  confidence: Object.freeze({ key: 'confidence', label: '育儿信心', fullLabel: '育儿信心' }),
});

export const OWN_PREGNANCY_AXES = Object.freeze([
  Object.freeze({ key: 'acceptance', label: '孕事接纳' }),
  Object.freeze({ key: 'pregnancyEnjoyment', label: '怀孕享受' }),
  Object.freeze({ key: 'stance', label: '孕况展现' }),
  Object.freeze({ key: 'parentalResponsibility', label: '亲职责任' }),
  Object.freeze({ key: 'birthConfidence', label: '分娩信心' }),
]);

export const PARENTAL_VIEW_AXES = Object.freeze([
  Object.freeze({ key: 'parentalIdentity', label: '亲职认同' }),
  Object.freeze({ key: 'offspringAnticipation', label: '后代期待' }),
  Object.freeze({ key: 'parentalDisclosure', label: '亲职公开' }),
  Object.freeze({ key: 'parentalResponsibility', label: '亲职责任' }),
  Object.freeze({ key: 'partnerCare', label: '孕伴关怀' }),
]);

export const MOOD_AXIS_LABELS_V183 = Object.freeze({
  mastery: '掌控',
  desire: '受孕意愿',
  conceptionDesire: '受孕意愿',
  impregnationDesire: '授孕意愿',
  autonomy: '自主',
  confidence: '育儿信心',
  acceptance: '孕事接纳',
  pregnancyEnjoyment: '怀孕享受',
  stance: '孕况展现',
  parentalResponsibility: '亲职责任',
  birthConfidence: '分娩信心',
  parentalIdentity: '亲职认同',
  offspringAnticipation: '后代期待',
  parentalDisclosure: '亲职公开',
  partnerCare: '孕伴关怀',
});

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readAxisNumber(source, ...keys) {
  if (!source || typeof source !== 'object') return null;
  for (const key of keys) {
    const raw = source[key];
    if (coreMoodAxes?.readMoodValue) {
      const parsed = coreMoodAxes.readMoodValue(raw);
      if (parsed !== null) return Math.round(parsed);
      continue;
    }
    if (raw === null || raw === undefined || raw === '') continue;
    const num = Number(raw);
    if (Number.isFinite(num)) return Math.round(num);
  }
  return null;
}

/**
 * 通用分段文字（优先直接调用核心 scripts/mood_axes.js 的 getMoodText）。
 */
export function describeMoodValueTier(value, axisKey = '') {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '未明';
  if (coreMoodAxes?.getMoodText && axisKey) {
    const def = coreMoodAxes.MOOD_CONSTANT_AXES?.[axisKey]
      || coreMoodAxes.MOOD_PREGNANCY_AXES?.[axisKey]
      || coreMoodAxes.MOOD_PARENTAL_AXES?.[axisKey];
    if (def) return coreMoodAxes.getMoodText(def, Number(value));
  }
  const num = Math.round(Number(value));
  if (num <= 0) return '极低（0）';
  if (num <= 25) return '偏低';
  if (num <= 50) return '中性偏低';
  if (num <= 75) return '偏高';
  if (num <= 100) return '极高';
  return '超常';
}

/**
 * 读取角色常驻繁育心情（按身份严格分列 4 / 4 / 5 轴，未知保留 null，0 保留 0）。
 * 已合入核心时直接透过 mood_axes.normalizePsychology 与 getConstantAxisKeys 读取。
 */
export function getNormalMoodAxes(chatState, name) {
  const moodView = getMoodViewShared(chatState, name);
  if (moodView) {
    if (!moodView.enabled) {
      // 开关关闭时核心 getMoodView().constant 回空数组；若需静态轴清单仅在开启时返回
      return [];
    }
    return moodView.constant.map((item) => {
      const meta = NORMAL_AXIS_META[item.key] || { label: item.label, fullLabel: item.label };
      return {
        key: item.key,
        label: meta.label,
        fullLabel: item.label || meta.fullLabel,
        value: item.value,
        text: item.text,
      };
    });
  }

  const identity = resolvePersonIdentity(chatState, name);
  const rawPsy = identity.sharedProfile?.psychology || {};
  const normalizedPsy = coreMoodAxes?.normalizePsychology ? coreMoodAxes.normalizePsychology(rawPsy) : null;
  const kind = identity.isDual ? 'dual' : (identity.isPureSire ? 'sire' : 'egg');

  if (normalizedPsy && coreMoodAxes?.getConstantAxisKeys) {
    const keys = coreMoodAxes.getConstantAxisKeys(kind);
    return keys.map((key) => {
      const def = coreMoodAxes.MOOD_CONSTANT_AXES?.[key];
      const meta = NORMAL_AXIS_META[key] || { label: def?.label || key, fullLabel: def?.label || key };
      return {
        key,
        label: meta.label,
        fullLabel: def?.label || meta.fullLabel,
        value: normalizedPsy.constant?.[key] ?? null,
      };
    });
  }

  // 未合入核心时的同形兼容回退
  const constant = (rawPsy.constant && typeof rawPsy.constant === 'object')
    ? rawPsy.constant
    : (rawPsy.normal && typeof rawPsy.normal === 'object' ? rawPsy.normal : {});
  const mens = rawPsy.mens && typeof rawPsy.mens === 'object' ? rawPsy.mens : {};
  const preg = rawPsy.preg && typeof rawPsy.preg === 'object' ? rawPsy.preg : {};

  const mastery = readAxisNumber(constant, 'mastery', 'mastery_value')
    ?? readAxisNumber(mens, 'mastery_value', 'mastery');
  const conceptionDesire = readAxisNumber(constant, 'conceptionDesire', 'conceptionDesire_value')
    ?? readAxisNumber(mens, 'conceptionDesire_value', 'desire_value', 'desire');
  const impregnationDesire = readAxisNumber(constant, 'impregnationDesire', 'impregnationDesire_value')
    ?? readAxisNumber(mens, 'impregnationDesire_value', 'impregnationDesire');
  const autonomy = readAxisNumber(constant, 'autonomy', 'autonomy_value')
    ?? readAxisNumber(mens, 'autonomy_value', 'autonomy');
  const confidence = readAxisNumber(constant, 'confidence', 'confidence_value')
    ?? readAxisNumber(mens, 'confidence_value', 'confidence')
    ?? readAxisNumber(preg, 'confidence_value', 'confidence');

  const keys = identity.isDual
    ? ['mastery', 'conceptionDesire', 'impregnationDesire', 'autonomy', 'confidence']
    : identity.isPureSire
      ? ['mastery', 'impregnationDesire', 'autonomy', 'confidence']
      : ['mastery', 'conceptionDesire', 'autonomy', 'confidence'];

  const valueMap = { mastery, conceptionDesire, impregnationDesire, autonomy, confidence };
  return keys.map((key) => ({
    key,
    label: NORMAL_AXIS_META[key].label,
    fullLabel: NORMAL_AXIS_META[key].fullLabel,
    value: valueMap[key],
  }));
}

function isCharacterCurrentlyPregnant(character) {
  if (coreMoodAxes?.getOwnPregnancyKey && character?.profile) {
    return coreMoodAxes.getOwnPregnancyKey(character.profile) !== '';
  }
  const stage = String(character?.profile?.base?.stage || '');
  return PREGNANCY_STAGES.includes(stage)
    || stage === '假孕期'
    || stage === '产兆前驱'
    || LABOR_STAGES.includes(stage);
}

function hasParentalMoodContainer(view) {
  if (!view || typeof view !== 'object') return null;
  // 对齐 V183_CORE_API.md §9.3：优先读取 view.parental，兼容 parentalMood / parentalPsychology / sireMood
  const candidate = view.parental || view.parentalMood || view.parentalPsychology || view.sireMood || view.mood;
  if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) return candidate;
  if (PARENTAL_VIEW_AXES.some((axis) => view[axis.key] !== undefined || view[`${axis.key}_value`] !== undefined)) {
    return view;
  }
  return null;
}

/**
 * 收集角色当下的情境心情分组（最多同时显示 1 张情境图，由使用者切换）：
 * - 本人当前妊娠（卵方/双身份处于妊娠、假孕或产程）→ 5 轴（优先读 psychology.pregnancy）
 * - 每一条符合视角、未封存、已建立亲职五轴的 outgoing pregnancyView → 5 轴（优先读 view.parental）
 * 另收集已封存历史（psychology.archives）供只读回顾。
 */
export function collectSituationalMoodContexts(chatState, name) {
  const moodView = getMoodViewShared(chatState, name);
  if (moodView) {
    const active = (moodView.contexts || []).map((ctxItem) => ({
      id: ctxItem.id,
      kind: ctxItem.kind === 'self' ? 'self' : 'parental',
      subject: ctxItem.subject,
      label: ctxItem.kind === 'self' ? '本人（本次妊娠）' : `${ctxItem.subject}（亲职心情）`,
      shortLabel: ctxItem.label || ctxItem.subject,
      pregKey: String(ctxItem.preg || ''),
      items: (ctxItem.items || []).map((axis) => ({
        key: axis.key,
        label: axis.label,
        value: axis.value,
        text: axis.text,
      })),
    }));
    const archived = (moodView.archives || []).map((entry) => ({
      kind: entry.kind === 'self' ? 'self' : 'parental',
      subject: entry.subject,
      pregKey: String(entry.preg || ''),
      archivedAt: entry.endedAtMinute != null ? `第 ${Math.floor(Number(entry.endedAtMinute) / 1440)} 日` : '',
      outcome: String(entry.outcome || ''),
      items: (entry.items || []).map((axis) => ({
        key: axis.key,
        label: axis.label,
        value: axis.value,
        text: axis.text,
      })),
    }));
    return { active, archived };
  }

  const target = String(name ?? '').trim();
  const identity = resolvePersonIdentity(chatState, target);
  const active = [];
  const archived = [];

  if (identity.hasEgg && identity.character?.profile) {
    const profile = identity.character.profile;
    const psy = profile.psychology || {};
    const pregMood = (psy.pregnancy && typeof psy.pregnancy === 'object')
      ? psy.pregnancy
      : (psy.currentPregnancy && typeof psy.currentPregnancy === 'object')
        ? psy.currentPregnancy
        : (psy.preg && typeof psy.preg === 'object' ? psy.preg : {});
    if (isCharacterCurrentlyPregnant(identity.character)) {
      const pregKey = String(pregMood.preg || profile.pregnant?.pregnancyKey || profile.pregnant?.pseudoKey || 'self');
      active.push({
        id: `self:${pregKey}`,
        kind: 'self',
        subject: target,
        label: '本人（本次妊娠）',
        shortLabel: '本人',
        pregKey,
        items: OWN_PREGNANCY_AXES.map((axis) => ({
          key: axis.key,
          label: axis.label,
          value: readAxisNumber(pregMood, axis.key, `${axis.key}_value`),
        })),
      });
    }
    const selfHistory = Array.isArray(psy.archives)
      ? psy.archives
      : Array.isArray(psy.archivedPregnancies)
        ? psy.archivedPregnancies
        : (Array.isArray(psy.pregHistory) ? psy.pregHistory : []);
    for (const entry of selfHistory) {
      if (!entry || typeof entry !== 'object') continue;
      archived.push({
        kind: 'self',
        subject: target,
        pregKey: String(entry.preg || entry.pregnancyKey || ''),
        archivedAt: String(entry.archivedAt || entry.time || (entry.endedAtMinute != null ? `第 ${Math.floor(Number(entry.endedAtMinute) / 1440)} 日` : '')),
        outcome: String(entry.outcome || ''),
        items: OWN_PREGNANCY_AXES.map((axis) => ({
          key: axis.key,
          label: axis.label,
          value: readAxisNumber(entry.values || entry.axes || entry.mood || entry, axis.key, `${axis.key}_value`),
        })),
      });
    }
  }

  // 精方/双身份对他人的亲职五轴（仅列已建立且未封存的 outgoing pregnancyViews）
  const rawViews = Array.isArray(chatState?.pregnancyViews) ? chatState.pregnancyViews : [];
  const seenKeys = new Set();
  for (let i = rawViews.length - 1; i >= 0; i -= 1) {
    const view = rawViews[i];
    if (!view || typeof view !== 'object') continue;
    const holder = String(view.holder ?? '').trim();
    const subject = String(view.subject ?? '').trim();
    if (!holder || !subject || holder !== target || holder === subject) continue;
    const moodSource = hasParentalMoodContainer(view);
    const parentalArchiveList = Array.isArray(view.parentalArchives)
      ? view.parentalArchives
      : (Array.isArray(view.archivedParentalMoods) ? view.archivedParentalMoods : []);
    if (parentalArchiveList.length > 0) {
      for (const entry of parentalArchiveList) {
        if (!entry || typeof entry !== 'object') continue;
        archived.push({
          kind: 'parental',
          subject,
          pregKey: String(entry.preg || entry.pregnancyKey || ''),
          archivedAt: String(entry.archivedAt || entry.time || (entry.endedAtMinute != null ? `第 ${Math.floor(Number(entry.endedAtMinute) / 1440)} 日` : '')),
          outcome: String(entry.outcome || ''),
          items: PARENTAL_VIEW_AXES.map((axis) => ({
            key: axis.key,
            label: axis.label,
            value: readAxisNumber(entry.values || entry.axes || entry.mood || entry, axis.key, `${axis.key}_value`),
          })),
        });
      }
    }
    if (!moodSource) continue;
    if (view.archived === true || moodSource.archived === true) {
      archived.push({
        kind: 'parental',
        subject,
        pregKey: String(view.preg || moodSource.preg || ''),
        archivedAt: String(view.archivedAt || moodSource.archivedAt || ''),
        outcome: String(view.outcome || moodSource.outcome || ''),
        items: PARENTAL_VIEW_AXES.map((axis) => ({
          key: axis.key,
          label: axis.label,
          value: readAxisNumber(moodSource, axis.key, `${axis.key}_value`),
        })),
      });
      continue;
    }
    const pregKey = String(view.preg || moodSource.preg || '');
    const id = `parental:${subject}:${pregKey}`;
    if (seenKeys.has(id)) continue;
    seenKeys.add(id);
    active.push({
      id,
      kind: 'parental',
      subject,
      label: `${subject}（亲职心情）`,
      shortLabel: subject,
      pregKey,
      items: PARENTAL_VIEW_AXES.map((axis) => ({
        key: axis.key,
        label: axis.label,
        value: readAxisNumber(moodSource, axis.key, `${axis.key}_value`),
      })),
    });
  }

  return { active, archived };
}

/**
 * 绘制 4 或 5 轴繁育心情雷达图：
 * - 未知（null/undefined）标注「未明」，不画成 0 分实点
 * - 明确 0 标注「0」，绘制在圆心实点以区分未知
 * - 图旁/图下方同时列出可读轴名与数值（390px 窄屏上下排布不截断）
 */
export function buildV183RadarSvg(items, { ariaLabel = '繁育心情雷达图' } = {}) {
  const list = Array.isArray(items) ? items : [];
  if (list.length < 3) return '';
  const cx = 100;
  const cy = 96;
  const radius = 56;
  const ringRatios = [0.25, 0.5, 0.75, 1];
  const points = list.map((item, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / list.length;
    const isKnown = item.value !== null && item.value !== undefined && Number.isFinite(Number(item.value));
    const clamped = isKnown ? Math.max(0, Math.min(100, Number(item.value))) : 0;
    const ratio = isKnown ? clamped / 100 : 0;
    return {
      ...item,
      isKnown,
      displayValue: isKnown ? String(Math.round(Number(item.value))) : '未明',
      x: cx + Math.cos(angle) * radius,
      y: cy + Math.sin(angle) * radius,
      px: cx + Math.cos(angle) * radius * ratio,
      py: cy + Math.sin(angle) * radius * ratio,
      lx: cx + Math.cos(angle) * (radius + 22),
      ly: cy + Math.sin(angle) * (radius + 22),
    };
  });

  const rings = ringRatios.map((r) => {
    const pts = list.map((_, index) => {
      const angle = -Math.PI / 2 + (index * 2 * Math.PI) / list.length;
      return `${(cx + Math.cos(angle) * radius * r).toFixed(1)},${(cy + Math.sin(angle) * radius * r).toFixed(1)}`;
    }).join(' ');
    return `<polygon points="${pts}" fill="none" stroke="currentColor" opacity="${r === 1 ? '0.38' : '0.14'}" />`;
  }).join('');

  const axes = points.map((pt) => `<line x1="${cx}" y1="${cy}" x2="${pt.x.toFixed(1)}" y2="${pt.y.toFixed(1)}" stroke="currentColor" opacity="${pt.isKnown ? '0.28' : '0.16'}"${pt.isKnown ? '' : ' stroke-dasharray="2 2"'} />`).join('');
  const knownCount = points.filter((pt) => pt.isKnown).length;
  const valuePolygon = knownCount > 0
    ? `<polygon points="${points.map((pt) => `${pt.px.toFixed(1)},${pt.py.toFixed(1)}`).join(' ')}" fill="currentColor" opacity="0.22" stroke="currentColor" stroke-width="1.5" />`
    : '';
  const dots = points.map((pt) => (pt.isKnown
    ? `<circle cx="${pt.px.toFixed(1)}" cy="${pt.py.toFixed(1)}" r="2.8" fill="currentColor" data-radar-known="true" />`
    : `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="2.4" fill="none" stroke="currentColor" stroke-dasharray="1.5 1.5" opacity="0.55" data-radar-known="false" />`)).join('');
  const labels = points.map((pt) => `<text x="${pt.lx.toFixed(1)}" y="${pt.ly.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="10.5">${escapeHtml(pt.label)}</text>`).join('');

  return `<svg class="bs-bt-track-radar" viewBox="0 0 200 192" role="img" aria-label="${escapeHtml(ariaLabel)}">
    ${rings}
    ${axes}
    ${valuePolygon}
    ${dots}
    <circle cx="${cx}" cy="${cy}" r="2" fill="currentColor" opacity="0.5" />
    ${labels}
  </svg>`;
}

function renderAxisReadoutList(items) {
  return `<dl class="bs-bt-mood-axis-list">${(items || []).map((item) => {
    const isKnown = item.value !== null && item.value !== undefined && Number.isFinite(Number(item.value));
    const display = isKnown ? String(Math.round(Number(item.value))) : '未明';
    const tierText = isKnown ? (item.text || describeMoodValueTier(item.value, item.key)) : '';
    return `<div class="bs-bt-mood-axis-row${isKnown ? '' : ' is-unknown'}" data-mood-axis="${escapeHtml(item.key)}">
      <dt>${escapeHtml(item.label)}</dt>
      <dd><strong>${escapeHtml(display)}</strong>${tierText ? `<span class="bs-bt-mood-axis-tier">${escapeHtml(tierText)}</span>` : ''}</dd>
    </div>`;
  }).join('')}</dl>`;
}

function renderRadarCard({ kind, title, items, headerExtraHtml = '', subtitle = '' }) {
  return `<div class="bs-bt-mood-radar-card" data-mood-radar="${escapeHtml(kind)}">
    <div class="bs-bt-mood-radar-head">
      <div class="bs-bt-mood-radar-title">${escapeHtml(title)}${subtitle ? `<span class="bs-bt-mood-radar-sub">${escapeHtml(subtitle)}</span>` : ''}</div>
      ${headerExtraHtml}
    </div>
    <div class="bs-bt-mood-radar-body">
      <div class="bs-bt-track-radar-wrap">${buildV183RadarSvg(items, { ariaLabel: title })}</div>
      ${renderAxisReadoutList(items)}
    </div>
  </div>`;
}

/**
 * 渲染同步于三处（注册页、心情页、快捷调试）的繁育心情开关控件。
 */
export function renderMoodToggleRow({ name, enabled, entry = 'track', compact = false } = {}) {
  const checked = Boolean(enabled);
  if (compact) {
    return `<button type="button" class="bs-bt-track-debug-button${checked ? ' is-active' : ''}" data-mood-toggle-entry="${escapeHtml(entry)}" data-mood-toggle-name="${escapeHtml(name || '')}" aria-pressed="${checked ? 'true' : 'false'}">
      <span class="bs-bt-track-debug-title">繁育心情</span>
      <span class="bs-bt-track-debug-state">${checked ? 'ON' : 'OFF'}</span>
    </button>`;
  }
  return `<div class="bs-bt-mood-toggle-bar" data-mood-toggle-entry="${escapeHtml(entry)}">
    <div class="bs-bt-mood-toggle-info">
      <strong>繁育心情</strong>
      <span>${checked ? '已开启：显示雷达图并允许模型依剧情记录心情变化' : '已关闭：隐藏雷达图，停止心情推测与更新；日记与认知纪录照常保留'}</span>
    </div>
    <button type="button" class="bs-bt-track-debug-button bs-bt-mood-toggle-btn${checked ? ' is-active' : ''}" data-mood-toggle-entry="${escapeHtml(entry)}" data-mood-toggle-name="${escapeHtml(name || '')}" aria-pressed="${checked ? 'true' : 'false'}">
      <span class="bs-bt-track-debug-state">${checked ? 'ON' : 'OFF'}</span>
    </button>
  </div>`;
}

function renderArchivedMoodSection(archived) {
  if (!Array.isArray(archived) || archived.length === 0) return '';
  return `<details class="bs-bt-mood-archive" data-mood-archive>
    <summary>已封存情境心情（${archived.length}）</summary>
    <div class="bs-bt-mood-archive-list">${archived.map((entry) => {
      const heading = entry.kind === 'self'
        ? `本人妊娠${entry.pregKey ? `（${entry.pregKey}）` : ''}`
        : `对 ${entry.subject} 的亲职心情${entry.pregKey ? `（${entry.pregKey}）` : ''}`;
      const meta = [entry.outcome, entry.archivedAt].filter(Boolean).join(' · ');
      return `<div class="bs-bt-track-card bs-bt-mood-archive-card">
        <div class="bs-bt-belief-head">
          <span class="bs-bt-cross-view-dir">${escapeHtml(heading)}</span>
          ${meta ? `<span class="bs-bt-belief-badge is-tone-muted">${escapeHtml(meta)}</span>` : ''}
        </div>
        ${renderAxisReadoutList(entry.items)}
      </div>`;
    }).join('')}</div>
  </details>`;
}

/**
 * 渲染完整心情页（卵方、纯精方、双身份共用；追踪页内只读，繁育心情开关仅位于注册页与变量页「调试」）：
 * - 开启时：上方固定 1 张常驻雷达图（4 或 5 轴），下方最多 1 张情境雷达图（本人妊娠 5 轴或对象亲职 5 轴）；
 *   0 组情境隐藏下图，1 组省略选单，2 组以上单一选单切换，不叠加不同情境
 * - 关闭时：隐藏雷达图并显示只读提示，完整保留本人认知现况（适用时）、最新产检（卵方）、本人认知滚动历史、跨人怀孕认知与日记
 */
export function renderV183MoodTab({
  chatState,
  ctx = null,
  name,
  role = 'female',
  selectedContextId = '',
  cognitionTimelineHtml = '',
  diarySectionHtml = '',
  pinBadgeHtml = '',
} = {}) {
  const identity = resolvePersonIdentity(chatState, name);
  const moodView = getMoodViewShared(chatState, name);
  const moodEnabled = moodView ? moodView.enabled : getCharacterMoodEnabled(chatState, name, ctx);
  const normalAxes = moodView
    ? moodView.constant.map((item) => {
      const meta = NORMAL_AXIS_META[item.key] || { label: item.label, fullLabel: item.label };
      return { key: item.key, label: meta.label, fullLabel: item.label || meta.fullLabel, value: item.value, text: item.text };
    })
    : getNormalMoodAxes(chatState, name);
  const { active: contexts, archived } = moodView
    ? {
      active: (moodView.contexts || []).map((ctxItem) => ({
        id: ctxItem.id,
        kind: ctxItem.kind === 'self' ? 'self' : 'parental',
        subject: ctxItem.subject,
        label: ctxItem.kind === 'self' ? '本人（本次妊娠）' : `${ctxItem.subject}（亲职心情）`,
        shortLabel: ctxItem.label || ctxItem.subject,
        pregKey: String(ctxItem.preg || ''),
        items: (ctxItem.items || []).map((axis) => ({ key: axis.key, label: axis.label, value: axis.value, text: axis.text })),
      })),
      archived: (moodView.archives || []).map((entry) => ({
        kind: entry.kind === 'self' ? 'self' : 'parental',
        subject: entry.subject,
        pregKey: String(entry.preg || ''),
        archivedAt: entry.endedAtMinute != null ? `第 ${Math.floor(Number(entry.endedAtMinute) / 1440)} 日` : '',
        outcome: String(entry.outcome || ''),
        items: (entry.items || []).map((axis) => ({ key: axis.key, label: axis.label, value: axis.value, text: axis.text })),
      })),
    }
    : collectSituationalMoodContexts(chatState, name);

  let activeContext = null;
  if (contexts.length > 0) {
    activeContext = contexts.find((item) => item.id === selectedContextId) || contexts[0];
  }

  let moodSectionHtml = '';
  if (moodEnabled) {
    const normalCard = renderRadarCard({
      kind: 'normal',
      title: '常驻繁育心情',
      subtitle: `${normalAxes.length} 轴`,
      items: normalAxes,
    });
    let situationalCard = '';
    if (activeContext) {
      const selectorHtml = contexts.length > 1
        ? `<label class="bs-bt-mood-context-picker">
            <span class="sr-only">切换情境</span>
            <select class="text_pole bs-bt-mood-context-select" data-mood-context-select data-mood-context-owner="${escapeHtml(name)}" aria-label="切换情境心情">
              ${contexts.map((item) => `<option value="${escapeHtml(item.id)}"${item.id === activeContext.id ? ' selected' : ''}>${escapeHtml(item.label)}</option>`).join('')}
            </select>
          </label>`
        : '';
      situationalCard = renderRadarCard({
        kind: 'situational',
        title: contexts.length > 1 ? '情境繁育心情' : activeContext.label,
        subtitle: contexts.length > 1 ? activeContext.shortLabel : '5 轴',
        items: activeContext.items,
        headerExtraHtml: selectorHtml,
      });
    }
    moodSectionHtml = `
      <div class="bs-bt-track-section bs-bt-mood-section" data-mood-panel="enabled">
        <div class="bs-bt-track-section-title">繁育心情</div>
        <div class="bs-bt-mood-radar-grid">
          ${normalCard}
          ${situationalCard}
        </div>
        ${renderArchivedMoodSection(archived)}
      </div>`;
  } else {
    moodSectionHtml = `
      <div class="bs-bt-track-section bs-bt-mood-section is-disabled" data-mood-panel="disabled">
        <div class="bs-bt-track-section-title">繁育心情</div>
        <div class="bs-bt-track-description-empty" data-mood-off-notice>繁育心情已关闭（可在变量页「调试」中开启；日记与认知纪录照常保留）</div>
        ${renderArchivedMoodSection(archived)}
      </div>`;
  }

  const profile = identity.hasEgg ? identity.character?.profile : null;
  const crossViews = collectCrossPersonViews(chatState, name);
  const crossRole = identity.hasEgg ? 'female' : 'sire';

  return `
    ${moodSectionHtml}
    ${identity.hasEgg ? `
      <div class="bs-bt-track-section" data-cognition-section="belief"><div class="bs-bt-track-section-title">本人认知现况</div>
        ${renderBeliefOverview(profile?.belief, { stage: profile?.base?.stage || '' })}
      </div>
      <div class="bs-bt-track-section" data-cognition-section="last-exam"><div class="bs-bt-track-section-title">最新产检（GM 对照）</div>
        ${renderLastExamCard(profile?.lastExam)}
      </div>` : ''}
    <div class="bs-bt-track-section" data-cognition-section="history"><div class="bs-bt-track-section-title">本人认知滚动历史</div>
      ${cognitionTimelineHtml}
    </div>
    <div class="bs-bt-track-section" data-cognition-section="cross-views"><div class="bs-bt-track-section-title">${crossRole === 'sire' ? '对他人的怀孕看法（只读）' : '跨人怀孕认知（只读）'}</div>
      ${renderCrossPersonViewsSection(crossViews, name, { role: crossRole, pinBadgeHtml })}
    </div>
    ${diarySectionHtml}
  `;
}
