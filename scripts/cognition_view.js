// 1.7.6 心情页与精方单页：本人认知现况（profile.belief）、最新检查 GM 对照（profile.lastExam）
// 与跨人怀孕认知（chatState.pregnancyViews，只读）的纯渲染辅助模块。
// 与本人滚动历史（cognitionRecords / cognitionEarlier）分开呈现；读取完整保存数据（不受提示词 20 笔截断）；
// 所有用户与模型文本严格 HTML 转义。
import { describeCognitionSummary } from './fetal_health.js';

const PREGNANCY_BELIEF_META = Object.freeze({
  unaware: { label: '未察觉', tone: 'neutral' },
  suspected: { label: '怀疑怀孕', tone: 'warn' },
  convinced: { label: '确信怀孕', tone: 'active' },
  denied: { label: '否认怀孕', tone: 'muted' },
});

const BELIEF_TEXT_FIELDS = Object.freeze([
  ['dueDate', '自认预产期'],
  ['reproductionType', '自认繁殖／胚型'],
  ['pregnancyHealth', '自认孕期健康'],
  ['laborBelief', '分娩认知'],
  ['cycle', '周期理解'],
  ['ovulation', '排卵理解'],
  ['fertility', '生育力认知'],
  ['contraception', '避孕认知'],
  ['fertilization', '受精认知'],
  ['special', '其他主观认定'],
]);

const CROSS_VIEW_TEXT_FIELDS = Object.freeze([
  ['dueDate', '自认预产期'],
  ['pregnancyHealth', '自认孕期健康'],
]);

const COGNITION_METHOD_LABELS = Object.freeze({
  test: '检测',
  prenatal: '诊察',
  perception: '感知',
  informed: '告知',
  guess: '猜测',
  experience: '经历',
});

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function own(obj, key) {
  return obj && typeof obj === 'object' && Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : null;
}

function formatBeliefNumber(value, suffix = '') {
  if (value === null || value === undefined || value === '') return '';
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  const rounded = Number(num.toFixed(2));
  return `${rounded}${suffix}`;
}

function hasAnyBeliefContent(belief, fields = BELIEF_TEXT_FIELDS) {
  if (!belief || typeof belief !== 'object') return false;
  if (String(belief.pregnancyBelief || '').trim()) return true;
  if (belief.stale === true) return true;
  if (formatBeliefNumber(belief.gestationDays) || formatBeliefNumber(belief.fetusCount) || formatBeliefNumber(belief.gestationSpeed)) return true;
  if (fields.some(([key]) => String(belief[key] || '').trim())) return true;
  if (Array.isArray(belief.fetuses) && belief.fetuses.length > 0) return true;
  return false;
}

function renderBeliefFetusList(fetuses, heading = '主观胎儿清单') {
  const list = Array.isArray(fetuses) ? fetuses.filter((item) => item && typeof item === 'object') : [];
  if (!list.length) return '';
  return `<div class="bs-bt-belief-fetuses">
    <div class="bs-bt-belief-subhead">${escapeHtml(heading)}（${list.length}）</div>
    <ul class="bs-bt-belief-fetus-list">${list.map((item, index) => {
      const parts = [];
      if (item.alive === false) parts.push('自认已逝／中止');
      else if (item.alive === true) parts.push('自认存活');
      const days = formatBeliefNumber(item.gestationDays, '天');
      if (days) parts.push(`自认孕龄 ${days}`);
      if (String(item.gender || '').trim()) parts.push(`性别：${String(item.gender).trim()}`);
      if (String(item.race || '').trim()) parts.push(`种族：${String(item.race).trim()}`);
      if (String(item.father || '').trim()) parts.push(`认定父：${String(item.father).trim()}`);
      if (String(item.health || '').trim()) parts.push(`健康：${String(item.health).trim()}`);
      if (String(item.position || '').trim()) parts.push(`胎位：${String(item.position).trim()}`);
      const idLabel = String(item.id || `#${index + 1}`).trim();
      const linked = item.embryoId !== undefined && item.embryoId !== null && item.embryoId !== '';
      return `<li class="bs-bt-belief-fetus-item${item.alive === false ? ' is-lost' : ''}">
        <span class="bs-bt-belief-fetus-title">第 ${index + 1} 胎（${escapeHtml(idLabel)}）${linked ? '<span class="bs-bt-belief-linked" title="已由引擎关联实体胎">已关联</span>' : '<span class="bs-bt-belief-linked is-unlinked" title="纯主观构想、误诊或未关联实体胎">未关联</span>'}</span>
        <span class="bs-bt-belief-fetus-meta">${escapeHtml(parts.join(' · ') || '暂无更多细节')}</span>
      </li>`;
    }).join('')}</ul>
  </div>`;
}

/** 心情页区块 1：本人当前主观认知现况（profile.belief） */
export function renderBeliefOverview(belief, { stage = '' } = {}) {
  const isPseudo = String(stage || '').trim() === '假孕期';
  if (!hasAnyBeliefContent(belief)) {
    return `<div class="bs-bt-track-card bs-bt-belief-card bs-bt-belief-card--empty">
      <div class="bs-bt-belief-head">
        <span class="bs-bt-belief-badge is-tone-unknown">怀孕认知：未知</span>
        ${isPseudo ? '<span class="bs-bt-belief-badge is-tone-pseudo" title="GM 阶段提示：当前处于假孕期，不代表角色知情">GM 阶段：假孕期</span>' : ''}
      </div>
      <div class="bs-bt-track-card-note">尚未建立当前认知现况（旧存档或暂无明确认知）；未知不代表角色相信未孕。</div>
    </div>`;
  }

  const pbKey = String(belief.pregnancyBelief || '').trim();
  const pbMeta = PREGNANCY_BELIEF_META[pbKey] || { label: pbKey || '未知', tone: 'unknown' };
  const numericItems = [
    ['自认孕龄', formatBeliefNumber(belief.gestationDays, ' 天')],
    ['自认胎数', formatBeliefNumber(belief.fetusCount, ' 胎')],
    ['自认孕速', formatBeliefNumber(belief.gestationSpeed, '×')],
  ].filter(([, text]) => Boolean(text));

  const textItems = BELIEF_TEXT_FIELDS
    .map(([key, label]) => [label, String(belief[key] || '').trim()])
    .filter(([, text]) => Boolean(text));

  const rows = [...numericItems, ...textItems];

  return `<div class="bs-bt-track-card bs-bt-belief-card${belief.stale ? ' is-stale' : ''}">
    <div class="bs-bt-belief-head">
      <span class="bs-bt-belief-badge is-tone-${escapeHtml(pbMeta.tone)}">怀孕认知：${escapeHtml(pbMeta.label)}</span>
      ${belief.stale ? '<span class="bs-bt-belief-badge is-tone-stale" title="认知与现状出现矛盾或长期离场未更新">陈旧待核</span>' : ''}
      ${isPseudo ? '<span class="bs-bt-belief-badge is-tone-pseudo" title="GM 阶段提示：当前处于假孕期，不代表角色知情">GM 阶段：假孕期</span>' : ''}
    </div>
    ${rows.length > 0 ? `<dl class="bs-bt-belief-grid">${rows.map(([label, text]) => `
      <div class="bs-bt-belief-row">
        <dt>${escapeHtml(label)}</dt>
        <dd>${escapeHtml(text)}</dd>
      </div>`).join('')}</dl>` : '<div class="bs-bt-track-card-note">仅记录基础怀孕信念，其余细节尚属未知。</div>'}
    ${renderBeliefFetusList(belief.fetuses, '主观胎儿清单')}
  </div>`;
}

/** 心情页区块 2：最新生殖／产前检查（含 GM 客观对照） */
export function renderLastExamCard(lastExam) {
  if (!lastExam || typeof lastExam !== 'object') {
    return '<div class="bs-bt-track-description-empty">暂无最近检查记录。</div>';
  }
  const time = String(lastExam.time || '').trim();
  const checkup = String(lastExam.checkup || '').trim();
  const truth = String(lastExam.truth || '').trim();
  if (!time && !checkup && !truth) {
    return '<div class="bs-bt-track-description-empty">暂无最近检查记录。</div>';
  }
  return `<div class="bs-bt-track-card bs-bt-exam-card">
    <div class="bs-bt-exam-head">
      <span class="bs-bt-exam-time">${escapeHtml(time || '未记时间')}</span>
      <span class="bs-bt-belief-badge is-tone-muted">纯检查・不自动改认知</span>
    </div>
    <div class="bs-bt-exam-block">
      <div class="bs-bt-exam-label">检查经过与口头诊断（checkup）</div>
      <div class="bs-bt-track-card-note bs-bt-exam-text">${escapeHtml(checkup || '（未记录）')}</div>
    </div>
    <div class="bs-bt-exam-block bs-bt-exam-block--truth">
      <div class="bs-bt-exam-label">GM 客观对照（truth・不代表任何人知情）</div>
      <div class="bs-bt-track-card-note bs-bt-exam-text">${escapeHtml(truth || '（未记录）')}</div>
    </div>
  </div>`;
}

function resolveParticipantMeta(chatState, name) {
  const character = own(chatState?.characters, name);
  const sire = own(chatState?.sires, name);
  if (character && typeof character === 'object' && character.profile) {
    return {
      isRegistered: true,
      isSireOnly: false,
      isOffscreen: character.profile?.base?.isHere === false,
    };
  }
  if (sire && typeof sire === 'object') {
    return {
      isRegistered: true,
      isSireOnly: true,
      isOffscreen: sire.isHere === false,
    };
  }
  return {
    isRegistered: false,
    isSireOnly: false,
    isOffscreen: false,
  };
}

/**
 * 收集某角色的跨人怀孕认知（严格按姓名精确相等比对，避免同名片段串号；
 * 直接读取 chatState.pregnancyViews 全部保存记录，不受提示词 20 笔截断，也不隐藏离场角色）。
 */
export function collectCrossPersonViews(chatState, personName) {
  const target = String(personName ?? '').trim();
  if (!target) return { outgoing: [], incoming: [] };
  const rawList = Array.isArray(chatState?.pregnancyViews) ? chatState.pregnancyViews : [];
  const outgoing = [];
  const incoming = [];
  const seen = new Set();

  // 倒序遍历使最近更新的方向排在前，但保留每一条完整数据、不截断
  for (let i = rawList.length - 1; i >= 0; i -= 1) {
    const item = rawList[i];
    if (!item || typeof item !== 'object') continue;
    const holder = String(item.holder ?? '').trim();
    const subject = String(item.subject ?? '').trim();
    if (!holder || !subject || holder === subject) continue;
    const pairKey = `${holder}\u0001${subject}`;
    if (seen.has(pairKey)) continue;
    seen.add(pairKey);

    const isOutgoing = holder === target;
    const isIncoming = subject === target;
    if (!isOutgoing && !isIncoming) continue;

    const belief = item.belief && typeof item.belief === 'object' && hasAnyBeliefContent(item.belief, CROSS_VIEW_TEXT_FIELDS)
      ? item.belief
      : null;
    const records = Array.isArray(item.cognitionRecords)
      ? item.cognitionRecords.filter((entry) => entry && typeof entry === 'object')
      : [];
    const earlier = item.cognitionSummary && typeof item.cognitionSummary === 'object'
      ? describeCognitionSummary(item.cognitionSummary)
      : '';
    if (!belief && !records.length && !earlier) continue;

    const entry = {
      holder,
      subject,
      preg: String(item.preg ?? '').trim(),
      holderMeta: resolveParticipantMeta(chatState, holder),
      subjectMeta: resolveParticipantMeta(chatState, subject),
      belief,
      records,
      earlier,
    };
    if (isOutgoing) outgoing.push(entry);
    if (isIncoming) incoming.push(entry);
  }
  return { outgoing, incoming };
}

function renderCrossViewCard(item, { pinBadgeHtml = '' } = {}) {
  const belief = item.belief;
  const pbKey = String(belief?.pregnancyBelief || '').trim();
  const pbMeta = PREGNANCY_BELIEF_META[pbKey] || { label: pbKey || '未知', tone: 'unknown' };
  const numericItems = belief ? [
    ['自认孕龄', formatBeliefNumber(belief.gestationDays, ' 天')],
    ['自认胎数', formatBeliefNumber(belief.fetusCount, ' 胎')],
  ].filter(([, text]) => Boolean(text)) : [];
  const textItems = belief ? CROSS_VIEW_TEXT_FIELDS
    .map(([key, label]) => [label, String(belief[key] || '').trim()])
    .filter(([, text]) => Boolean(text)) : [];
  const rows = [...numericItems, ...textItems];
  const records = Array.isArray(item.records) ? item.records : [];
  const historySummaryLabel = `方向历史（${records.length} 条${item.earlier ? '＋更早摘要' : ''}）`;
  const timelineKey = JSON.stringify(['cross-view-history', item.holder, item.subject]);

  return `<article class="bs-bt-track-card bs-bt-cross-view-card${belief?.stale ? ' is-stale' : ''}" data-view-holder="${escapeHtml(item.holder)}" data-view-subject="${escapeHtml(item.subject)}">
    <div class="bs-bt-belief-head">
      <span class="bs-bt-cross-view-dir">${escapeHtml(item.holder)} → ${escapeHtml(item.subject)}</span>
      <span class="bs-bt-belief-badge is-tone-${escapeHtml(pbMeta.tone)}">怀孕看法：${escapeHtml(pbMeta.label)}</span>
      ${belief?.stale ? '<span class="bs-bt-belief-badge is-tone-stale" title="长期未同场或对方妊娠已变动，看法可能陈旧">陈旧待核</span>' : ''}
      ${item.holderMeta?.isSireOnly ? '<span class="bs-bt-belief-badge is-tone-muted">纯精方</span>' : ''}
      ${item.holderMeta?.isOffscreen ? '<span class="bs-bt-belief-badge is-tone-muted">持有人离场</span>' : ''}
      ${item.subjectMeta?.isOffscreen ? '<span class="bs-bt-belief-badge is-tone-muted">对象离场</span>' : ''}
      ${!item.holderMeta?.isRegistered ? '<span class="bs-bt-belief-badge is-tone-muted">持有人未注册</span>' : ''}
      ${!item.subjectMeta?.isRegistered ? '<span class="bs-bt-belief-badge is-tone-muted">对象未注册</span>' : ''}
    </div>
    ${rows.length > 0 ? `<dl class="bs-bt-belief-grid">${rows.map(([label, text]) => `
      <div class="bs-bt-belief-row">
        <dt>${escapeHtml(label)}</dt>
        <dd>${escapeHtml(text)}</dd>
      </div>`).join('')}</dl>` : `<div class="bs-bt-track-card-note">${belief ? '仅记录基础怀孕看法，其余细节未知。' : '当前无结构化看法，仅留方向历史记录。'}</div>`}
    ${belief ? renderBeliefFetusList(belief.fetuses, '主观胎儿看法') : ''}
    <details class="bs-bt-cross-view-history" data-timeline-entry="${escapeHtml(timelineKey)}">
      <summary class="bs-bt-cross-view-history-summary">${escapeHtml(historySummaryLabel)}</summary>
      ${item.earlier ? `<div class="bs-bt-track-description-empty bs-bt-cross-view-earlier">${escapeHtml(item.earlier)}</div>` : ''}
      ${records.length > 0 ? `<ol class="bs-bt-cross-view-history-list">${records.map((entry) => {
        const methodKey = String(entry.method || '').trim();
        const methodText = methodKey ? (COGNITION_METHOD_LABELS[methodKey] || methodKey) : '记录';
        const timeText = String(entry.time || '').trim() || '未记时间';
        return `<li class="bs-bt-cross-view-history-item${methodKey ? ` is-method-${escapeHtml(methodKey)}` : ''}">
          <div class="bs-bt-cross-view-history-head">${entry.pin ? pinBadgeHtml : ''}<span>${escapeHtml(timeText)} · ${escapeHtml(methodText)}</span></div>
          <div class="bs-bt-track-card-note bs-bt-cross-view-history-body">${escapeHtml(entry.content || '')}</div>
        </li>`;
      }).join('')}</ol>` : '<div class="bs-bt-track-description-empty">暂无该方向的历史记录。</div>'}
    </details>
  </article>`;
}

/**
 * 渲染玩家只读跨人怀孕认知区块：
 * - role='female'（卵方心情页）：分开列出「她对别人的看法」与「别人对她的看法」，与本人认知清晰区隔
 * - role='sire'（纯精方单页）：只列出「他对别人的怀孕看法」（精方不会作为 subject）
 */
export function renderCrossPersonViewsSection(viewsOrChatState, personName, { role = 'female', pinBadgeHtml = '' } = {}) {
  const data = viewsOrChatState && Array.isArray(viewsOrChatState.outgoing) && Array.isArray(viewsOrChatState.incoming)
    ? viewsOrChatState
    : collectCrossPersonViews(viewsOrChatState, personName);
  const outgoing = data.outgoing || [];
  const incoming = data.incoming || [];

  if (role === 'sire') {
    if (!outgoing.length) {
      return '<div class="bs-bt-track-description-empty" data-cross-views-group="outgoing">暂无对他人的怀孕看法记录。</div>';
    }
    return `<div class="bs-bt-cross-views-groups">
      <div class="bs-bt-cross-views-group" data-cross-views-group="outgoing">
        <div class="bs-bt-cross-views-subhead">对他人的看法（${outgoing.length}）</div>
        <div class="bs-bt-cross-views-list">${outgoing.map((item) => renderCrossViewCard(item, { pinBadgeHtml })).join('')}</div>
      </div>
    </div>`;
  }

  if (!outgoing.length && !incoming.length) {
    return '<div class="bs-bt-track-description-empty">暂无跨人怀孕看法记录（仅在剧情写明某人对他人怀孕形成看法时记录）。</div>';
  }

  return `<div class="bs-bt-cross-views-groups">
    <div class="bs-bt-cross-views-group" data-cross-views-group="outgoing">
      <div class="bs-bt-cross-views-subhead">对别人的看法（${outgoing.length}）</div>
      ${outgoing.length
        ? `<div class="bs-bt-cross-views-list">${outgoing.map((item) => renderCrossViewCard(item, { pinBadgeHtml })).join('')}</div>`
        : '<div class="bs-bt-track-description-empty">暂无对他人的怀孕看法记录。</div>'}
    </div>
    <div class="bs-bt-cross-views-group" data-cross-views-group="incoming">
      <div class="bs-bt-cross-views-subhead">别人对她的看法（${incoming.length}）</div>
      ${incoming.length
        ? `<div class="bs-bt-cross-views-list">${incoming.map((item) => renderCrossViewCard(item, { pinBadgeHtml })).join('')}</div>`
        : '<div class="bs-bt-track-description-empty">暂无他人对她怀孕的看法记录。</div>'}
    </div>
  </div>`;
}
