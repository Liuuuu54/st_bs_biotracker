import { ICONS } from './gestation_icons.js';
import { describeHardBlock, AFTERBIRTH_LABELS, AFTERBIRTH_MAX_SEVERITY, getFluidGrade, getLeakRate } from './gestation_fluid.js';

// v1.7.5 第五阶段：孕液不再单独成块。状态放进左上角「胎儿／营养器官」清单，主页只留本轮实际发生的短提示。
// 一律只读手机已投影的可见资料（data.fetuses、gestationView.pools 的可见 embryoIds），不从内部编号推断隐藏胎。

const media = new Map([['amniotic', '羊水'], ['egg', '卵内液'], ['uterineMilk', '宫腔液'], ['symbiotic', '共生介质']]);
const tissue = type => Object.hasOwn(AFTERBIRTH_LABELS, type) ? AFTERBIRTH_LABELS[type] : '产后组织';
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const row = (label, value) => `<div class="bs-bt-track-meta-row"><span class="bs-bt-track-meta-label">${label}</span><span class="bs-bt-track-meta-value">${value}</span></div>`;
const kv = (label, value) => value ? `<div class="bs-bt-womb-kv"><span class="bs-bt-womb-kv-label">${esc(label)}</span><span class="bs-bt-womb-kv-value">${value}</span></div>` : '';
const orders = list => '第' + list.join('、') + '胎';

// 调试与旧测试共用：一池的名称、量与定性状态（不含 mL 文字）
export function describePool(pool, seal, index, count) {
  const label = (media.get(pool.medium) || '孕液') + (count > 1 ? ' ' + (index + 1) : '');
  const volume = Math.max(0, Math.round(pool.volumeMl) || 0);
  const kind = pool.ruptured ? 'ruptured' : pool.medium === 'uterineMilk' ? 'cavity' : 'sealed';
  const leaking = volume > 0 && getLeakRate({ kind, seal }) > 0;
  const grade = pool.medium === 'egg' ? '卵内封存' : getFluidGrade(pool.ratio)?.label;
  const state = [grade, pool.ruptured && '已破水', leaking && '外漏中',
    !leaking && pool.refilling && '孵后正在补充'].filter(Boolean).join(' · ');
  return { label, volume, state };
}

// 五格定性液量（Gemini 规格）：近乎无液、严重过少 1 格，偏少 2，正常 3，偏多 4，过多以上 5
const marks = { near_dry: 0, severe_low: 1, low: 2, normal: 3, high: 4, excess: 5, severe_excess: 5 };
function levelBar(key) {
  const n = marks[key] ?? 0;
  return `<span class="bs-bt-fluid-level" aria-hidden="true">${Array.from({ length: 5 }, (_, i) => i < n ? '<b></b>' : '<i></i>').join('')}</span>`;
}

const visibleOf = data => Array.isArray(data?.fetuses) ? data.fetuses : [];
const poolsOf = data => Array.isArray(data?.womb?.gestationView?.pools) ? data.womb.gestationView.pools : [];
const orderOf = (visible, id) => visible.findIndex(f => Number(f?.embryoId) === Number(id)) + 1;

/**
 * describeFetusSupply 的文字有两类：真正的供养／供乳（「供养略差」「子宫乳不够吃」……），
 * 以及蛋的状态（「软壳」「已失壳…」「卵黄已吃完…」）。后者列在「状态」，不能标成供养
 */
export function isSupplyLabel(label) {
  return /^(供养|子宫乳)/.test(String(label || ''));
}

/** 宫内孵出、靠子宫乳的胎：供乳写在胎卡的「供乳」行，状态标签不再重复 */
export function isMilkFed(item, data) {
  if (item?.organ?.label === '子宫乳') return true;
  return findFetusPool(data, item?.embryoId)?.medium === 'uterineMilk';
}

/** 这一胎所在的池（只认可见 embryoIds）；孕中孕内胎、待着床胎没有 */
export function findFetusPool(data, embryoId) {
  return poolsOf(data).find(p => (p.embryoIds || []).map(Number).includes(Number(embryoId))) || null;
}

/** 液量定性：五格 + 文字；外漏、孵后补充照 describePool 判 */
function fluidAmount(pool, seal) {
  if (pool.medium === 'egg') return esc('卵内封存');
  const grade = getFluidGrade(pool.ratio);
  const { state } = describePool(pool, seal);
  return (grade ? levelBar(grade.key) : '') + esc(state || '未知');
}

/** 膜与壳：照池的介质与胚型 */
function membraneText(item, pool) {
  const type = String(item?.embryoType || '');
  if (pool.medium === 'uterineMilk') return '已在宫内破壳孵出';
  if (pool.medium === 'symbiotic') return '共生介质包裹';
  if (pool.medium === 'egg') return type === '卵胎生' ? '卵膜包裹，尚未孵出' : type === '胎转卵生' ? '结晶蛋壳封存' : '卵壳封存';
  return pool.ruptured ? '羊膜已破' : '羊膜完整';
}

/**
 * 胎儿卡补充行（第五阶段）：膜壳、液量五格定性、同池的可见胎序、个别供乳。
 * 供养器官那一行沿用 index.js 的 renderFetusOrganLine
 */
export function renderFetusGestationRows(item, data) {
  if (!item || item.pendingImplantation) return '';
  const pool = findFetusPool(data, item.embryoId);
  const view = data?.womb?.gestationView;
  const visible = visibleOf(data);
  const rows = [];
  const milkFed = isMilkFed(item, data);
  // 宫内孵出的胎：宫腔乳液存量五格只在营养器官页，胎卡只写已孵化与自己的供乳
  if (milkFed) {
    rows.push(kv('膜壳', esc('已在宫内破壳孵出')));
    rows.push(kv('供乳', esc(isSupplyLabel(item.supplyLabel) ? item.supplyLabel : '充足')));
    return rows.join('');
  }
  if (pool) {
    rows.push(kv('膜壳', esc(membraneText(item, pool))));
    rows.push(kv(media.get(pool.medium) || '孕液', fluidAmount(pool, Number(view?.cervicalSeal))));
    const mates = (pool.embryoIds || []).filter(id => Number(id) !== Number(item.embryoId)).map(id => orderOf(visible, id)).filter(Boolean).sort((a, b) => a - b);
    if (mates.length) {
      const word = pool.medium === 'egg' ? '同壳' : pool.medium === 'symbiotic' ? '同一介质' : '共囊';
      rows.push(kv(word, esc(orders(mates))));
    }
  }
  return rows.join('');
}

// ── 营养器官分页 ──

/**
 * 按实体去重的器官清单：可见胎的器官按 organId 合并（没有 id 时退回各胎一份），
 * 宫内孵出后的子宫乳合成一个「宫腔乳液」，存量读宫腔池、供乳逐胎列；隐藏胎只会让可见胎序少列，不会多出条目
 */
export function buildOrganEntries(data) {
  const visible = visibleOf(data);
  const entries = new Map();
  visible.forEach((item, index) => {
    const organ = item?.organ;
    if (!organ?.visible || item.pendingImplantation) return;
    const milk = organ.label === '子宫乳';
    const key = milk ? 'cavity' : item.organId != null && item.organId !== '' ? `o:${item.organId}` : `f:${item.embryoId}`;
    const entry = entries.get(key) || {
      key, milk, kind: organ.kind, label: milk ? '宫腔乳液' : organ.label, spot: milk ? '' : organ.spot || '',
      tags: milk ? [] : [...(organ.tags || [])], fetuses: [], supply: [],
    };
    entry.fetuses.push(index + 1);
    entry.supply.push({ order: index + 1, label: item.supplyLabel || '' });
    entries.set(key, entry);
  });
  return [...entries.values()];
}

function renderOrganEntry(entry, data) {
  const icon = entry.milk ? ICONS.uterineMilk : ICONS[entry.kind === 'amorphous' ? 'symbioticCore' : entry.kind === 'yolk' ? 'egg' : 'placenta'] || '';
  const head = `<div class="bs-bt-organ-head">${icon}<strong>${esc(entry.label)}</strong>${entry.spot ? `<span>${esc(entry.spot)}</span>` : ''}</div>`;
  const lines = [kv('供给', esc(orders(entry.fetuses)))];
  if (entry.milk) {
    const pool = poolsOf(data).find(p => p.medium === 'uterineMilk');
    if (pool) lines.push(kv('存量', fluidAmount(pool, Number(data?.womb?.gestationView?.cervicalSeal))));
    lines.push(kv('供乳', esc(entry.supply.map(s => `第${s.order}胎 ${isSupplyLabel(s.label) ? s.label : '充足'}`).join('；'))));
  } else {
    // 器官本身的状态与各胎的蛋况（软壳、失壳……）列「状态」；只有真正的供养文字才进「供养」
    const status = entry.supply.filter(s => s.label && !isSupplyLabel(s.label)).map(s => `第${s.order}胎 ${s.label}`);
    const state = [entry.tags.join('・'), status.join('；')].filter(Boolean).join('；');
    if (state) lines.push(kv('状态', esc(state)));
    const supply = entry.supply.filter(s => isSupplyLabel(s.label)).map(s => `第${s.order}胎 ${s.label}`);
    lines.push(kv('供养', esc(supply.length ? supply.join('；') : '正常')));
  }
  return `<div class="bs-bt-organ-entry" data-organ-key="${esc(entry.key)}">${head}${lines.join('')}</div>`;
}

/** 第三产程逐件：只有队首有进度；只有队首且实际受阻才亮受阻 */
function renderAfterbirthQueue(items) {
  return items.map((item, i) => {
    const pct = i ? 0 : Math.min(100, Math.max(0, Math.floor(100 * item.progress) || 0));
    const level = ['', '轻度滞留', '重度滞留', '三级滞留'][item.severity] || '';
    const title = [tissue(item.type), level].filter(Boolean).join(' · ');
    const state = i ? '等待排出' : item.blocked ? ICONS.blocked + '受阻' : '排出中';
    const entry = row((Object.hasOwn(ICONS, item.type) ? ICONS[item.type] : '') + esc(title), state)
      + (!i && item.blocked ? `<div class="bs-bt-organ-blocked" role="alert">${esc(describeHardBlock(item.type))}</div>` : '');
    if (i) return entry;
    return entry + `<div class="bs-bt-track-progress-bar${item.blocked ? ' is-held' : ''}" role="progressbar" aria-label="${esc(title)}" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><div class="bs-bt-track-progress-fill" style="width:${pct}%"></div></div>`;
  }).join('');
}

function expelledOf(data) {
  const view = data?.womb?.gestationView;
  return view?.afterbirthExpelled || data?.expelledThisRound || [];
}

/** 营养器官分页的内容；没有可列的东西回 '' */
export function renderOrganTab(data) {
  const parts = [];
  const items = data?.thirdStage ? data?.womb?.gestationView?.afterbirth || [] : [];
  const done = expelledOf(data);
  if (items.length || (data?.thirdStage && done.length)) {
    const queue = items.length ? renderAfterbirthQueue(items) : row('产后组织', '已排净，产后观察');
    const recent = done.length ? row('本轮已排出', esc(done.map(i => tissue(i.type)).join('、'))) : '';
    parts.push(`<div class="bs-bt-organ-afterbirth" data-gestation-panel><div class="bs-bt-organ-head">${ICONS.placenta}<strong>${items.length ? '产后组织排出 · 待排 ' + items.length + ' 件' : '产后观察'}</strong></div><div class="bs-bt-track-meta">${queue}${recent}</div></div>`);
  }
  parts.push(...buildOrganEntries(data).map(entry => renderOrganEntry(entry, data)));
  return parts.join('');
}

export function hasOrganTab(data) {
  return renderOrganTab(data) !== '';
}

/** 清单分页：第三产程自动切到器官；使用者在本次第三产程里手动切过就照他的 */
export function pickWombCardsTab(data, chosen) {
  if (chosen === 'fetuses' || chosen === 'organs') return chosen;
  return data?.thirdStage && hasOrganTab(data) ? 'organs' : 'fetuses';
}

export function renderWombCardsTabs(active, { fetuses = 0, organs = 0 } = {}) {
  const tab = (key, label, count) => `<button type="button" role="tab" class="bs-bt-womb-cards-tab" id="bs-bt-womb-tab-${key}" data-womb-cards-tab="${key}" aria-controls="bs-bt-womb-tabpanel-${key}" aria-selected="${active === key}" tabindex="${active === key ? 0 : -1}">${label}${count ? `（${count}）` : ''}</button>`;
  return `<div class="bs-bt-womb-cards-tabs" role="tablist" aria-label="胎儿与营养器官">${tab('fetuses', '胎儿', fetuses)}${tab('organs', '营养器官', organs)}</div>`;
}

// ── 主页：本轮实际事件短提示 ──

// 本轮实际发生的事。黏液栓状态不代表持续见红，宫腔内有乳也不代表正在外漏。
function roundNotes(round) {
  if (!round) return [];
  const notes = [];
  if (round.gush?.totalMl > 0) notes.push(round.bloodyRupture ? '破水伴血丝' : '破水涌出');
  if (round.bloodyShow && !round.bloodyRupture) notes.push('见红');
  if (round.leak?.totalMl > 0) {
    const kinds = new Set((round.leak.pools || []).map(p => p.medium));
    if (kinds.has('amniotic')) notes.push('羊水渗漏');
    if (kinds.has('uterineMilk')) notes.push('宫腔液渗出');
    if (kinds.has('symbiotic')) notes.push('共生介质渗出');
    if (!kinds.size) notes.push('有液体渗出');
  }
  if (round.adjust?.totalMl) notes.push(round.adjust.totalMl > 0 ? '羊水增多' : '羊水减少');
  return notes;
}

/**
 * 主页短提示：只有本轮实际发生的事（破水、见红、外漏、羊水增减、本轮排出）与队首实际受阻；
 * 逐池状态与逐件进度在左上角清单。没有事件回 ''
 */
export function renderGestationPanel(data) {
  const lines = [];
  const notes = roundNotes(data?.fluidRound);
  if (notes.length) lines.push(row('孕液', esc(notes.join(' · '))));
  const done = expelledOf(data);
  if (done.length) lines.push(row('排出', esc(done.map(i => tissue(i.type)).join('、'))));
  const head = data?.thirdStage ? (data?.womb?.gestationView?.afterbirth || [])[0] : null;
  if (head?.blocked) lines.unshift(`<div class="bs-bt-blocked-notice" role="alert"><strong>${ICONS.blocked}排出受阻</strong><div>${esc(describeHardBlock(head.type))}</div></div>`);
  if (!lines.length) return '';
  return `<div class="bs-bt-track-section bs-bt-gestation-notes" data-gestation-panel><div class="bs-bt-track-section-title">本轮</div><div class="bs-bt-track-meta">${lines.join('')}</div></div>`;
}

export function renderFluidDebug(view, escapeHtml) {
  if (!view?.pools?.length) return '';
  const field = (label, value, max, key) => `<div class="bs-bt-track-debug-field">
    <label><span class="bs-bt-track-debug-label">${label}</span>
    <input class="text_pole" type="number" min="0" max="${max}" step="any" required value="${value}"></label>
    <button type="button" class="menu_button" data-fluid-key="${escapeHtml(key)}">应用</button></div>`;
  return `<div class="bs-bt-track-section"><div class="bs-bt-track-section-title">孕液与宫颈</div>
    <fieldset class="bs-bt-track-debug-form">${field('宫颈封闭度 (%)', Number(view.cervicalSeal), 100, '')}
    ${view.pools.map((p, i) => {
      const { label, volume } = describePool(p, view.cervicalSeal, i, view.pools.length);
      return field(label + ' (mL)', volume, 99999, p.key);
    }).join('')}</fieldset><div class="bs-bt-track-debug-hint">单项修改，不改变膜况，不触发事件。</div></div>`;
}

export function renderAfterbirthDebug(data) {
  if (!data?.thirdStage) return '';
  const options = Object.entries(AFTERBIRTH_LABELS).flatMap(([type, label]) =>
    Array.from({ length: AFTERBIRTH_MAX_SEVERITY[type] + 1 }, (_, severity) =>
      `<option value="${type}:${severity}">${label} · ${severity} 级</option>`)).join('');
  return `<div class="bs-bt-track-section"><div class="bs-bt-track-section-title">第三产程调试</div>
    <fieldset class="bs-bt-track-debug-form">
      <label class="bs-bt-track-debug-field">队首有效时数<input class="text_pole" type="number" min="0" step="any" required></label>
      <button type="button" class="menu_button" data-afterbirth-edit="hours">设置时数</button>
      <label class="bs-bt-track-debug-field">测试组织<select class="text_pole">${options}</select></label>
      <button type="button" class="menu_button" data-afterbirth-edit="replace">替换为单件</button>
      <button type="button" class="menu_button" data-afterbirth-edit="mixed">替换为混合测试组</button>
    </fieldset><div class="bs-bt-track-debug-hint">替换会重置待排清单与进度。混合组含碎壳、残膜及三级滞留胎盘。</div></div>`;
}

export function readAfterbirthEdit(button) {
  const form = button.closest('fieldset');
  if (button.dataset.afterbirthEdit === 'hours') {
    const input = form.querySelector('input');
    return input.reportValidity() ? { headHours: input.valueAsNumber } : null;
  }
  const [type, level] = form.querySelector('select').value.split(':');
  const items = button.dataset.afterbirthEdit === 'mixed'
    ? [{ type: 'shellFragment', severity: 0 }, { type: 'eggMembrane', severity: 1 }, { type: 'placenta', severity: 3 }]
    : [{ type, severity: Number(level) }];
  return { items, headHours: 0 };
}
