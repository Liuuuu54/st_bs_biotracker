// v1.8.3 §6.9 共用外观编辑器与即时像素预览（卵方、纯精方、双身份统一使用）。
// 严格复用 buildBellyCloseupState + createBellyAnimator + 既有画布管线；
// 编辑体态基准，预览按当下状态叠加孕期与产后增量，套用时不把增量写回基准；
// 换人或换聊天严格隔离草稿，不调用 bsGrowBody 或 bsPhysiology。

import {
  DISPLAY_ANUS_SHAPES,
  DISPLAY_NAVELS,
  DISPLAY_NAVEL_SIZES,
  DISPLAY_NIPPLE_PRESETS,
  DISPLAY_NIPPLE_SIZES,
  DISPLAY_SKIN_PRESETS,
  DISPLAY_STRETCH_MARKS,
  DISPLAY_VULVA_SCALES,
  normalizeDisplay,
  normalizeDisplayColor,
} from './display_colors.js';
import { getCupLabel, getHipText } from './maternal_body.js';
import {
  applyAppearanceShared,
  clampNumber,
  FRAME_REFERENCE_POINTS,
  getAppearanceDraftShared,
  getBodyBuildTextV183,
  getCoreAppearanceModule,
  getFrameLabel,
  getMuscleLabel,
  getSharedGrowthAvailability,
  normalizePhysique,
  PHYSIQUE_OPTIONS,
  readSharedBodyBaseline,
  readSharedCurrentBody,
  readSharedDisplay,
  resolvePersonIdentity,
  writeSharedBodyBaseline,
  writeSharedDisplay,
} from './ui_v183_adapter.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * 按 (chatKey, name) 隔离外观编辑草稿：换人、换聊天时自动丢弃旧草稿，避免串用。
 */
export function createAppearanceDraftManager() {
  let activeKey = '';
  let draft = null;

  const makeKey = (chatKey, name) => `${String(chatKey || '')}\u0001${String(name || '').trim()}`;

  const readInitial = (chatState, name) => {
    const coreDraft = getAppearanceDraftShared(chatState, name);
    const fullDisplay = readSharedDisplay(chatState, name);
    if (coreDraft) {
      return {
        body: {
          physique: coreDraft.physique,
          frame: coreDraft.frame,
          muscle: coreDraft.muscle,
          build: coreDraft.build,
          bust: coreDraft.bust,
          hip: coreDraft.hip,
        },
        display: normalizeDisplay({
          ...fullDisplay,
          skinColor: coreDraft.skinColor ?? null,
          nippleColor: coreDraft.nippleColor ?? null,
        }),
        dirty: false,
      };
    }
    return {
      body: readSharedBodyBaseline(chatState, name),
      display: fullDisplay,
      dirty: false,
    };
  };

  return {
    getKey() {
      return activeKey;
    },
    ensure(chatKey, name, chatState) {
      const nextKey = makeKey(chatKey, name);
      if (nextKey !== activeKey || !draft) {
        activeKey = nextKey;
        draft = readInitial(chatState, name);
      }
      return draft;
    },
    get(chatKey, name) {
      return makeKey(chatKey, name) === activeKey ? draft : null;
    },
    updateBody(chatKey, name, chatState, patch = {}) {
      const current = this.ensure(chatKey, name, chatState);
      if (patch.physique !== undefined) {
        // 切换底模只改 physique，不重设其他数值或改变生殖身份
        current.body.physique = normalizePhysique(patch.physique, current.body.physique);
      }
      for (const key of ['frame', 'muscle', 'build', 'bust', 'hip']) {
        if (patch[key] === undefined) continue;
        current.body[key] = Math.round(clampNumber(patch[key], 0, 100, current.body[key]));
      }
      current.dirty = true;
      return current;
    },
    updateDisplay(chatKey, name, chatState, key, value) {
      const current = this.ensure(chatKey, name, chatState);
      const isColor = key === 'skinColor' || key === 'nippleColor';
      current.display = normalizeDisplay({
        ...current.display,
        [key]: isColor ? normalizeDisplayColor(value) : value,
      });
      current.dirty = true;
      return current;
    },
    reset(chatKey, name, chatState) {
      activeKey = makeKey(chatKey, name);
      draft = readInitial(chatState, name);
      return draft;
    },
    clear() {
      activeKey = '';
      draft = null;
    },
  };
}

const EXTRA_DISPLAY_KEYS = Object.freeze(['nippleSize', 'navel', 'navelSize', 'stretchMarks', 'anusShape', 'vulvaMaturity', 'vulvaTraces']);

/**
 * 将草稿应用到角色权威记录：优先调用核心 scripts/appearance.js 的 applyAppearance（整笔验证，错一项全不写）；
 * 不回写孕期增量、不改 bsGrowBody 季度锚点、不产生剧情事件。
 */
export function applyAppearanceDraftToState(chatState, name, draft) {
  if (!chatState || !name || !draft) return { applied: false, message: '没有可套用的外观。', changed: [] };
  if (getCoreAppearanceModule()?.applyAppearance) {
    const body = draft.body || {};
    const display = draft.display || {};
    const corePayload = {
      ...(body.physique !== undefined ? { physique: body.physique } : {}),
      ...(body.frame !== undefined ? { frame: body.frame } : {}),
      ...(body.muscle !== undefined ? { muscle: body.muscle } : {}),
      ...(body.build !== undefined ? { build: body.build } : {}),
      ...(body.bust !== undefined ? { bust: body.bust } : {}),
      ...(body.hip !== undefined ? { hip: body.hip } : {}),
      ...(display.skinColor !== undefined ? { skinColor: display.skinColor } : {}),
      ...(display.nippleColor !== undefined ? { nippleColor: display.nippleColor } : {}),
    };
    const coreRes = applyAppearanceShared(chatState, name, corePayload);
    const isNoChange = coreRes && !coreRes.applied && coreRes.message === '外观没有变动。';
    if (!coreRes?.applied && !isNoChange) {
      return { applied: false, message: coreRes?.message || '外观验证失败。', changed: [] };
    }
    // 额外的像素显示项（乳晕大小、肚脐、妊娠纹、外阴比例等）在核心验证通过后再写入
    const currentDisplay = readSharedDisplay(chatState, name);
    const nextDisplay = normalizeDisplay({ ...currentDisplay, ...display });
    const extraChanged = EXTRA_DISPLAY_KEYS.filter((key) => nextDisplay[key] !== currentDisplay[key]);
    if (extraChanged.length > 0) {
      writeSharedDisplay(chatState, name, nextDisplay);
    }
    const allChanged = [...(coreRes?.changed || []), ...extraChanged];
    if (allChanged.length === 0) {
      return { applied: false, message: coreRes?.message || '外观没有变动。', changed: [] };
    }
    return { applied: true, message: coreRes?.applied ? coreRes.message : '已套用显示选项。', changed: allChanged };
  }
  const bodyOk = writeSharedBodyBaseline(chatState, name, draft.body);
  const displayOk = writeSharedDisplay(chatState, name, draft.display);
  return bodyOk && displayOk
    ? { applied: true, message: '已套用外观。', changed: ['body', 'display'] }
    : { applied: false, message: '套用外观失败。', changed: [] };
}

export function formatAppearanceBodyReadout(key, body) {
  const value = Math.round(clampNumber(body?.[key], 0, 100, 50));
  if (key === 'frame') return `${getFrameLabel(value)}（${value}）`;
  if (key === 'muscle') return `${getMuscleLabel(value)}（${value}）`;
  if (key === 'build') return `${getBodyBuildTextV183(value, body?.muscle ?? 50)}（${value}）`;
  if (key === 'bust') return `${getCupLabel(value)} 罩杯（${value}）`;
  if (key === 'hip') return `${getHipText(value)}（${value}）`;
  return String(value);
}

/**
 * 渲染共用外观编辑器 HTML（含实时像素预览槽位、体格底模切换、五项体态基准拉杆、肤色/乳头色等）。
 */
export function renderSharedAppearanceEditorHtml({
  chatState,
  name,
  draft,
  palette,
  keepOriginalColors = false,
  mono = false,
  lockedRowsHtml = '',
} = {}) {
  const identity = resolvePersonIdentity(chatState, name);
  const { delta } = readSharedCurrentBody(chatState, name);
  const growth = getSharedGrowthAvailability(chatState, name);
  const growthHint = growth
    ? (growth.available
      ? '本季身体成长（bsGrowBody）可用；此处手动套用不消耗季度次数。'
      : `本季已成长过，下季解锁：${growth.nextUnlockText || '下一历法季'}；此处手动套用不改季度纪录。`)
    : '编辑体态基准并即时预览；套用仅做手动校正，不消耗季度成长次数，也不产生剧情事件。';
  const body = draft?.body || readSharedBodyBaseline(chatState, name);
  const colors = normalizeDisplay(draft?.display || readSharedDisplay(chatState, name));
  const hasDelta = delta.build >= 0.5 || delta.bust >= 0.5 || delta.hip >= 0.5;

  const physiqueButtons = PHYSIQUE_OPTIONS.map((opt) => `
    <button type="button" class="bs-bt-option-chip${body.physique === opt.value ? ' is-active' : ''}" data-appearance-physique="${opt.value}" aria-pressed="${body.physique === opt.value ? 'true' : 'false'}">${escapeHtml(opt.label)}</button>
  `).join('');

  const framePresetButtons = FRAME_REFERENCE_POINTS.map((point) => `
    <button type="button" class="bs-bt-option-chip bs-bt-frame-preset${body.frame === point.value ? ' is-active' : ''}" data-appearance-frame-preset="${point.value}">${escapeHtml(point.label)} ${point.value}</button>
  `).join('');

  const sliderRow = (key, label, scaleLabels, extraHtml = '') => {
    const value = Math.round(clampNumber(body[key], 0, 100, 50));
    return `<div class="bs-bt-track-debug-field bs-bt-appearance-slider-field">
      <div class="bs-bt-track-debug-label">${escapeHtml(label)}：<span data-appearance-body-word="${key}">${escapeHtml(formatAppearanceBodyReadout(key, body))}</span></div>
      <input type="range" data-appearance-body="${key}" min="0" max="100" step="1" value="${value}" aria-label="${escapeHtml(label)}" />
      <div class="bs-bt-gestation-slider-scale">${scaleLabels.map((s) => `<span>${escapeHtml(s)}</span>`).join('')}</div>
      ${extraHtml}
    </div>`;
  };

  const colorGroup = (key, title, presets) => {
    const current = colors[key];
    const chips = presets.map(({ color, label }) => {
      const active = label === '预设' ? !current : current === color;
      return `<button type="button" class="bs-bt-color-swatch${active ? ' is-active' : ''}" data-display-key="${key}" data-display-color="${label === '预设' ? '' : color}" style="background:${color}" title="${escapeHtml(label)}" aria-label="${escapeHtml(`${title}：${label}`)}"></button>`;
    }).join('');
    return `<div class="bs-bt-color-group">
      <div class="bs-bt-color-title">${escapeHtml(title)}<span class="bs-bt-inline-status">${current ? `自订 ${current}` : '预设'}</span></div>
      <div class="bs-bt-color-swatches">${chips}
        <label class="bs-bt-color-custom" title="自订颜色"><input type="color" data-display-key="${key}" value="${current || presets.find((p) => p.label === '预设').color}" /><span>自订</span></label>
      </div>
    </div>`;
  };

  const choices = (key, title, options, hint = '', fallback = options[0].value) => {
    const current = colors[key];
    const buttons = options.map(({ value, label }) => {
      const active = current === null ? value === fallback : current === value;
      return `<button type="button" class="bs-bt-option-chip${active ? ' is-active' : ''}" data-display-option="${key}" data-display-value="${value === fallback ? '' : escapeHtml(String(value))}">${escapeHtml(label)}</button>`;
    }).join('');
    return `<div class="bs-bt-color-group"><div class="bs-bt-color-title">${escapeHtml(title)}${hint ? `<span class="bs-bt-inline-status">${escapeHtml(hint)}</span>` : ''}</div><div class="bs-bt-color-swatches">${buttons}</div></div>`;
  };

  const strip = (list) => (Array.isArray(list) ? list : []).map((color) => `<span class="bs-bt-color-chip" style="background:${color}"></span>`).join('');

  return `
    <div class="bs-bt-appearance-preview-card" data-appearance-preview-owner="${escapeHtml(name)}">
      <div class="bs-bt-appearance-preview-head">
        <span class="bs-bt-color-title">实时像素预览</span>
        <span class="bs-bt-inline-status" data-appearance-dirty-badge>${draft?.dirty ? '有未套用草稿' : '与当前档案一致'}</span>
      </div>
      <div class="bs-bt-belly bs-bt-appearance-belly" data-appearance-belly-host>
        <div class="bs-bt-belly-slot" data-appearance-belly-slot></div>
      </div>
      <div class="bs-bt-inline-status">${hasDelta ? '编辑的是孕前体态基准；预览已叠加当前孕期／产后增量，套用时不会将增量写回基准。' : escapeHtml(growthHint)}</div>
    </div>

    <div class="bs-bt-appearance-body-card" data-appearance-body-editor>
      <div class="bs-bt-color-group">
        <div class="bs-bt-color-title">体格底模<span class="bs-bt-inline-status">只切换底模，不重设其他数值或生殖身份</span></div>
        <div class="bs-bt-color-swatches">${physiqueButtons}</div>
      </div>
      ${sliderRow('frame', '连续骨架', ['纤巧 0', '标准 50', '魁梧 100'], `<div class="bs-bt-color-swatches bs-bt-frame-presets">${framePresetButtons}</div>`)}
      ${sliderRow('build', '相对体重', ['纤瘦 0', '匀称 50', '丰硕 100'])}
      ${sliderRow('muscle', '肌肉量', ['极低 0', '标准 50', '极度发达 100'])}
      ${sliderRow('bust', '胸部基准', ['AAA 0', 'D 50', 'I 100'])}
      ${sliderRow('hip', '臀部基准', ['窄 0', '适中 50', '宽大 100'])}
      <div class="bs-bt-action-row bs-bt-appearance-actions">
        <button type="button" class="menu_button" data-appearance-apply>套用外观</button>
        <button type="button" class="menu_button" data-appearance-reset>还原草稿</button>
      </div>
    </div>

    ${colorGroup('skinColor', '肤色', DISPLAY_SKIN_PRESETS)}
    ${colorGroup('nippleColor', '乳头色', DISPLAY_NIPPLE_PRESETS)}
    ${choices('nippleSize', '乳晕大小', DISPLAY_NIPPLE_SIZES, '乳晕与乳头一起缩放', 1)}
    ${choices('navel', '肚脐', DISPLAY_NAVELS, '照出生方式选择：卵生可选淡疤或没有')}
    ${choices('navelSize', '肚脐大小', DISPLAY_NAVEL_SIZES)}
    ${identity.hasEgg ? choices('stretchMarks', '妊娠纹', DISPLAY_STRETCH_MARKS, '照胎量长，产后淡成银白') : ''}
    ${identity.hasEgg ? DISPLAY_VULVA_SCALES.map(({ key, label, low, high }) => {
      const value = colors[key] ?? 50;
      return `<div class="bs-bt-color-group"><div class="bs-bt-color-title">${escapeHtml(label)}<span class="bs-bt-inline-status">外阴分页：${escapeHtml(low)} ↔ ${escapeHtml(high)}，现在 ${value}</span></div>
        <input type="range" min="0" max="100" step="5" value="${value}" data-display-scale="${key}" aria-label="${escapeHtml(label)}" style="width:100%" /></div>`;
    }).join('') : ''}
    ${identity.hasEgg ? choices('anusShape', '肛门造型', DISPLAY_ANUS_SHAPES, '外阴分页的肛门，自选、不绑布局') : ''}
    ${lockedRowsHtml}
    ${palette ? `<div class="bs-bt-color-group">
      <div class="bs-bt-color-title">目前主题的实际颜色</div>
      <div class="bs-bt-color-strip">${strip(palette.skin)}<span class="bs-bt-color-gap"></span>${strip([...(palette.areolaPale || []), ...(palette.areolaDark || [])])}</div>
    </div>` : ''}
    <div class="bs-bt-inline-status">肤色、乳头色与显示选项仅用于像素画面，不送提示词。${keepOriginalColors ? '目前已开启「身体与内视图保留原色」。' : mono ? '目前为单色主题，整体使用单一色调。' : ''}</div>
  `;
}
