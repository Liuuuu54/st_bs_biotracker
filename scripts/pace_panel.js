// 追踪页的「调适」面板（1.7.6）：三轴目前快慢、个体倍率与具名状态。
// 只管画面与读表单；数值规则都在 speed_states.js，套用与存档在 index.js。
import { DUE_DATE_DAYS } from './stage_config.js';
import { getPersonKind, updatePersonProfile } from './person.js';
import { getGestationEffectiveSpeed } from './state.js';
import {
  clearSpeedState, describeSpeedAxes, describeSpeedDuration, getLaborSpeed, getNeedSpeed, setIndividualSpeed, setSpeedState,
  GESTATION_TARGET_MAX_DAYS, GESTATION_TARGET_MIN_DAYS, SPEED_AXIS_LABELS, SPEED_AXIS_MAX,
} from './speed_states.js';

const DURATION_LABELS = { permanent: '长期', pregnancy: '到这一胎的产后恢复结束', timed: '限时（小时）', condition: '到条件满足' };
const round = (value) => Math.round(Number(value) * 1000) / 1000;
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

/** 面板要的资料。gestationSpeed 是目前有效孕速，speciesSpeed 是种族孕速 */
export function buildPaceView(profile, { now = 0, gestationSpeed = 1, speciesSpeed = 1 } = {}) {
  const bio = profile?.bio || {};
  const speedText = (value) => (value === 0 ? '停住' : `×${round(value)}`);
  const length = (speed) => `${Math.max(1, Math.round(DUE_DATE_DAYS / speed))} 天`;
  return {
    gestation: gestationSpeed <= 0 ? '停住' : `整个孕期约 ${length(gestationSpeed)}${Math.abs(gestationSpeed - speciesSpeed) > 1e-6 ? `（种族原本约 ${length(speciesSpeed)}）` : ''}`,
    labor: speedText(getLaborSpeed(profile)),
    need: speedText(getNeedSpeed(profile)),
    own: {
      gestation: bio.gestationTargetDays ? '' : round(bio.gestationModifierMultiplier ?? 1),
      gestationDays: bio.gestationTargetDays ? round(bio.gestationTargetDays) : '',
      labor: round(bio.laborSpeedMultiplier ?? 1),
      need: round(bio.needSpeedMultiplier ?? 1),
    },
    states: (Array.isArray(profile?.speedStates) ? profile.speedStates : []).map((item) => ({
      name: item.name,
      player: item.source === 'player',
      text: `${describeSpeedAxes(item)}；${describeSpeedDuration(item, now)}${item.reason ? `；${item.reason}` : ''}`,
      // 填回表单用；限时的给剩余小时
      form: {
        name: item.name, reason: item.reason || '', duration: item.duration,
        gestation: item.gestationDays ? '' : round(item.gestation ?? 1), gestationDays: item.gestationDays ? round(item.gestationDays) : '',
        labor: round(item.labor ?? 1), need: round(item.need ?? 1),
        hours: item.duration === 'timed' ? Math.max(0.01, Math.round((Number(item.until) - now) / 0.6) / 100) : '', condition: item.condition || '',
      },
    })),
  };
}

function renderAxisInputs(prefix, values) {
  const field = (key, label, attributes) => `<label>${label}<input type="number" class="text_pole" data-${prefix}="${key}" ${attributes} step="any" value="${escapeHtml(values[key] ?? '')}" /></label>`;
  return `<div class="bs-bt-pace-grid">
      ${field('gestation', '妊娠倍率', `min="0" max="${SPEED_AXIS_MAX.gestation}" placeholder="1"`)}
      ${field('gestationDays', '或：足月要几天', `min="${GESTATION_TARGET_MIN_DAYS}" max="${GESTATION_TARGET_MAX_DAYS}" placeholder="不指定"`)}
      ${field('labor', `${SPEED_AXIS_LABELS.labor}倍率`, `min="0" max="${SPEED_AXIS_MAX.labor}" placeholder="1"`)}
      ${field('need', '需求倍率', `min="0" max="${SPEED_AXIS_MAX.need}" placeholder="1"`)}
    </div>`;
}

export function renderPacePanel(name, view) {
  if (!view) return '';
  const states = view.states.map((item) => `
      <div class="bs-bt-pace-state">
        <span><b>${escapeHtml(item.name)}</b>${item.player ? '（玩家设定）' : ''}　${escapeHtml(item.text)}</span>
        <button type="button" class="menu_button" data-pace-edit="${escapeHtml(JSON.stringify(item.form))}">编辑</button>
        <button type="button" class="menu_button" data-pace-clear="${escapeHtml(item.name)}">解除</button>
      </div>`).join('');
  return `
    <details class="bs-bt-track-section bs-bt-holding bs-bt-pace" data-pace-for="${escapeHtml(name)}">
      <summary class="bs-bt-track-section-title">调适</summary>
      <div class="bs-bt-track-debug-hint">目前：妊娠 ${escapeHtml(view.gestation)}；${SPEED_AXIS_LABELS.labor} ${view.labor}；需求 ${view.need}。三轴互不影响，0 是停住；只改之后的推进，不回算已经过去的时间。</div>
      <div class="bs-bt-pace-heading">个体倍率</div>
      ${renderAxisInputs('pace-own', view.own)}
      <div class="bs-bt-holding-row">
        <button type="button" class="menu_button" data-pace-action="own">套用</button>
        <button type="button" class="menu_button" data-pace-action="reset">重设为 1</button>
      </div>
      <div class="bs-bt-pace-heading">状态</div>
      ${states || '<div class="bs-bt-track-debug-hint">没有生效中的状态。剧情写到加护、诅咒、蛰伏之类时，追踪模型会自己建立；也可以在下面手动加。</div>'}
      <div class="bs-bt-pace-heading">新增或覆写状态</div>
      <div class="bs-bt-holding-row">
        <input type="text" class="text_pole" data-pace-state="name" maxlength="40" placeholder="名称（同名就是覆写）" />
        <input type="text" class="text_pole" data-pace-state="reason" maxlength="200" placeholder="原因或来源" />
      </div>
      ${renderAxisInputs('pace-state', {})}
      <div class="bs-bt-holding-row">
        <select class="text_pole" data-pace-state="duration" aria-label="期限">${Object.entries(DURATION_LABELS).map(([key, label]) => `<option value="${key}">${label}</option>`).join('')}</select>
        <input type="number" class="text_pole" data-pace-state="hours" min="0.01" step="any" placeholder="几小时" hidden />
        <input type="text" class="text_pole" data-pace-state="condition" maxlength="200" placeholder="解除条件" hidden />
        <button type="button" class="menu_button" data-pace-action="state">套用</button>
      </div>
      <div class="bs-bt-track-debug-hint">手动设的状态，追踪模型不能改也不能解除。</div>
    </details>`;
}

function readFields(root, prefix) {
  return Object.fromEntries([...root.querySelectorAll(`[data-${prefix}]`)].map((node) => [node.getAttribute(`data-${prefix}`), String(node.value ?? '').trim()]));
}

/** 表单 → setSpeedState 的参数：空白的倍率就是 1；期限用不到的栏位不带 */
export function toStateInput(fields) {
  const number = (value) => (value === '' || value === undefined ? undefined : Number(value));
  const gestationDays = number(fields.gestationDays);
  return {
    name: fields.name,
    reason: fields.reason || '玩家设定',
    duration: fields.duration || 'permanent',
    ...(gestationDays === undefined ? { gestation: number(fields.gestation) ?? 1 } : { gestationDays, gestation: number(fields.gestation) }),
    labor: number(fields.labor) ?? 1,
    need: number(fields.need) ?? 1,
    ...(fields.duration === 'timed' ? { hours: number(fields.hours) } : {}),
    ...(fields.duration === 'condition' ? { condition: fields.condition } : {}),
  };
}

/** 套用面板上的动作到角色档案；失败不改动。回传 { ok, message } */
export function applyPaceAction(profile, action, fields = {}, now = 0) {
  if (action === 'reset') return { ...setIndividualSpeed(profile, {}), message: '个体倍率已重设为 1' };
  if (action === 'own') return setIndividualSpeed(profile, fields);
  if (action === 'clear') return clearSpeedState(profile, fields.name, { source: 'player' });
  if (action === 'state') return setSpeedState(profile, toStateInput(fields), { source: 'player', now });
  return { ok: false, message: '不认得的动作' };
}

/**
 * 以人为单位套用（1.8.3）：卵方、双身份三轴都能改；纯精方只有需求一轴，给了妊娠或分娩就拒绝。
 * 失败不改动。回传 { ok, message }；快照与存档由呼叫端处理。
 */
export function applyPersonPace(chatState, name, action, fields = {}) {
  const kind = getPersonKind(chatState, name);
  if (!kind) return { ok: false, message: `没有名为 ${name || '（空）'} 的角色。` };
  const used = (key) => fields[key] !== undefined && fields[key] !== null && fields[key] !== '' && Number(fields[key]) !== 1;
  if (kind === 'sire' && ['own', 'state'].includes(action)) {
    if (used('gestation') || used('labor') || (fields.gestationDays ?? '') !== '') return { ok: false, message: '纯精方只有需求倍率，没有妊娠与分娩。' };
    if (action === 'state' && (fields.need ?? '') !== '' && Number(fields.need) === 1) return { ok: false, message: '需求倍率是 1，没有要变的速度。' };
  }
  return updatePersonProfile(chatState, name, (profile) => {
    const result = applyPaceAction(profile, action, fields, Math.max(0, Number(chatState.minutesPassed) || 0));
    if (result.ok && kind !== 'sire') profile.bio = { ...(profile.bio || {}), gestationEffectiveSpeed: getGestationEffectiveSpeed(profile) };
    return result;
  });
}

/** 绑定面板；onApply(name, action, fields) 由 index.js 套用并存档 */
export function bindPacePanel(root, { onApply, onToggle, isOpen } = {}) {
  root.querySelectorAll('[data-pace-for]').forEach((panel) => {
    const name = panel.dataset.paceFor;
    const field = (key) => panel.querySelector(`[data-pace-state="${key}"]`);
    const syncDuration = () => {
      field('hours').hidden = field('duration').value !== 'timed';
      field('condition').hidden = field('duration').value !== 'condition';
    };
    panel.open = Boolean(isOpen?.(name));
    panel.addEventListener('toggle', () => onToggle?.(name, panel.open));
    field('duration').addEventListener('change', syncDuration);
    panel.querySelectorAll('[data-pace-action]').forEach((node) => node.addEventListener('click', () => {
      const action = node.dataset.paceAction;
      onApply?.(name, action, action === 'state' ? readFields(panel, 'pace-state') : action === 'own' ? readFields(panel, 'pace-own') : {});
    }));
    panel.querySelectorAll('[data-pace-clear]').forEach((node) => node.addEventListener('click', () => onApply?.(name, 'clear', { name: node.dataset.paceClear })));
    panel.querySelectorAll('[data-pace-edit]').forEach((node) => node.addEventListener('click', () => {
      for (const [key, value] of Object.entries(JSON.parse(node.dataset.paceEdit))) if (field(key)) field(key).value = value;
      syncDuration();
      field('name').focus();
    }));
  });
}
