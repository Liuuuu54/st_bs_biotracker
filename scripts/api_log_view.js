// API 日志视窗（1.6.2）：独立挂在 document.body 上，设定面板没开时也能从错误提示直接打开。
// 左边是最近的调用，右边是选中那一笔的每个请求：送出的请求体、原始回应、错误，可以复制或整份汇出。
import {
  buildApiLogExport, clearApiLog, describeAttempt, describeTransport, diagnoseApiCall, getApiLogCall, getApiLogCalls, readUpstreamMessage, subscribeApiLog,
} from './api_log.js';

const ROOT_ID = 'bs-bt-apilog';
let selectedId = 0;
let unsubscribe = null;
let version = '';
/** 「设定 API」钮：由插件面板接上（打开面板并切到系统页）；没接上时不显示 */
let settingsHandler = null;
/** 最近一个「点此查看 API 日志」提示：打开日志时收掉，免得盖在视窗上（toastr 的层级比任何视窗都高） */
let failureToast = null;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTime(ms) {
  if (!ms) return '';
  const date = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** 回应是 JSON 就排版，方便看 finish_reason、tool_calls 这些栏位；不是就原样 */
function prettyText(text) {
  const value = String(text || '');
  const trimmed = value.trim();
  if (!trimmed || !/^[{[]/.test(trimmed)) return value;
  try {
    return JSON.stringify(JSON.parse(trimmed), null, 2);
  } catch {
    return value;
  }
}

const STATUS_LABELS = { ok: '成功', error: '失败', pending: '进行中' };

function renderList(root) {
  const list = root.querySelector('[data-apilog-list]');
  const calls = getApiLogCalls();
  if (!calls.length) {
    list.innerHTML = '<p class="bs-bt-apilog-empty">还没有 API 请求。日志只保留在这个分页里，重新整理就会清空。</p>';
    return;
  }
  list.innerHTML = calls.map((call) => {
    const diagnosis = diagnoseApiCall(call);
    const sub = diagnosis ? diagnosis.title : `${STATUS_LABELS[call.status] || call.status} · ${call.exchanges.length} 个请求`;
    return `
    <button type="button" class="bs-bt-apilog-item is-${call.status}${call.id === selectedId ? ' is-selected' : ''}" data-apilog-id="${call.id}">
      <span class="bs-bt-apilog-item-head"><b>#${call.id} ${escapeHtml(call.label || call.flow)}</b><span>${formatTime(call.startedAt)}</span></span>
      <span class="bs-bt-apilog-item-sub">${escapeHtml(sub)}</span>
    </button>`;
  }).join('');
}

function block(title, text, key, open = false) {
  if (!String(text || '').length) return '';
  return `
    <details class="bs-bt-apilog-block"${open ? ' open' : ''}>
      <summary><span>${title}（${String(text).length} 字）</span><button type="button" class="menu_button bs-bt-apilog-copy" data-apilog-copy="${key}">复制</button></summary>
      <pre>${escapeHtml(text)}</pre>
    </details>`;
}

/** 一个请求：最后那个（决定成败的）展开回应与错误，前面的全部收着 */
function renderExchange(ex, index, last) {
  const attempt = describeAttempt(ex.attempt);
  return `
    <section class="bs-bt-apilog-exchange" data-apilog-exchange="${index}">
      <h4>${index + 1}. ${escapeHtml(ex.phase || '请求')}${attempt ? ` · ${escapeHtml(attempt)}` : ''}</h4>
      <div class="bs-bt-apilog-meta">
        <span class="${ex.ok ? 'is-ok' : 'is-bad'}">${ex.status ? `HTTP ${ex.status}` : '没有回应'}</span>
        <span>${escapeHtml(describeTransport(ex.transport))}</span>
        <span>${(ex.durationMs / 1000).toFixed(1)} 秒</span>
      </div>
      <div class="bs-bt-apilog-url">${escapeHtml(ex.url)}</div>
      ${block('错误', ex.error, 'error', last)}
      ${block('原始回应', prettyText(ex.responseText), 'response', last)}
      ${block('请求内容', prettyText(ex.requestText), 'request')}
      ${block('前一跳（改道前那一站的回答，不是这次的错误）', ex.previousHop, 'hop')}
    </section>`;
}

/** 收起来的前面几个请求：一行看出各自的结果 */
function earlierLine(ex) {
  const said = ex.ok ? '' : readUpstreamMessage(ex.responseText || ex.error).slice(0, 80);
  return `${ex.status ? `HTTP ${ex.status}` : '没有回应'}${said ? `：${said}` : ''}`;
}

function renderDetail(root) {
  const detail = root.querySelector('[data-apilog-detail]');
  const call = getApiLogCall(selectedId);
  if (!call) {
    detail.innerHTML = '<p class="bs-bt-apilog-empty">选一笔调用查看请求与原始回应。</p>';
    return;
  }
  const diagnosis = diagnoseApiCall(call);
  const exchanges = call.exchanges;
  const lastIndex = exchanges.length - 1;
  const earlier = exchanges.slice(0, lastIndex);
  const earlierHtml = earlier.length ? `
    <details class="bs-bt-apilog-earlier">
      <summary>前面 ${earlier.length} 个请求（重试与改道）</summary>
      <ol class="bs-bt-apilog-earlier-list">${earlier.map((ex) => `<li>${escapeHtml(ex.phase)}${describeAttempt(ex.attempt) ? ` · ${escapeHtml(describeAttempt(ex.attempt))}` : ''}：${escapeHtml(earlierLine(ex))}</li>`).join('')}</ol>
      ${earlier.map((ex, index) => renderExchange(ex, index, false)).join('')}
    </details>` : '';
  detail.innerHTML = `
    <div class="bs-bt-apilog-summary">
      <div><b>#${call.id} ${escapeHtml(call.label || call.flow)}</b> · ${STATUS_LABELS[call.status] || call.status} · ${formatTime(call.startedAt)}${call.endedAt ? `–${formatTime(call.endedAt)}` : ''}</div>
      <div>模型：${escapeHtml(call.model || '—')} · 共 ${exchanges.length} 个请求</div>
      ${diagnosis ? `
      <div class="bs-bt-apilog-diagnosis">
        <b>${escapeHtml(diagnosis.title)}</b>
        ${diagnosis.upstream ? `<div>上游说：${escapeHtml(diagnosis.upstream)}</div>` : ''}
        <div>${escapeHtml(diagnosis.hint)}</div>
      </div>` : ''}
      ${call.notes.length ? `<ul class="bs-bt-apilog-notes">${call.notes.map((note) => `<li>${escapeHtml(note)}</li>`).join('')}</ul>` : ''}
      ${call.error ? block('完整错误讯息', call.error, 'call-error', !diagnosis) : ''}
    </div>
    ${lastIndex >= 0 ? `<h3 class="bs-bt-apilog-section">${call.status === 'error' ? '最后一个请求（决定成败的那一个）' : '最后一个请求'}</h3>${renderExchange(exchanges[lastIndex], lastIndex, true)}` : '<p class="bs-bt-apilog-empty">这笔还没有发出请求（或在组请求时就失败了）。</p>'}
    ${earlierHtml}`;
}

function render(root) {
  renderList(root);
  renderDetail(root);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    area.remove();
    return ok;
  }
}

function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportFilename(call) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  return call ? `bs-biotracker-api-log-${call.id}-${stamp}.json` : `bs-biotracker-api-log-${stamp}.json`;
}

const EXPORT_NOTICE = '汇出的档案含有送给模型的完整请求（剧情原文、角色状态），API Key 已隐去。传给别人前请先确认内容。';

function ensureRoot() {
  let root = document.getElementById(ROOT_ID);
  if (root) return root;
  root = document.createElement('div');
  root.id = ROOT_ID;
  root.className = 'bs-bt-apilog';
  root.hidden = true;
  // A transformed mobile host can become the containing block for fixed
  // descendants. Use the top layer when available, with the same backdrop.
  if (typeof root.showPopover === 'function') {
    root.popover = 'manual';
    Object.assign(root.style, { margin: '0', border: '0', background: 'transparent' });
  }
  root.innerHTML = `
    <div class="bs-bt-apilog-backdrop" data-apilog-close></div>
    <div class="bs-bt-apilog-dialog" role="dialog" aria-modal="true" aria-label="API 日志" tabindex="-1">
      <header class="bs-bt-apilog-head">
        <b>API 日志</b>
        <span class="bs-bt-apilog-hint">最近 20 次调用，只存在这个分页</span>
        <span class="bs-bt-apilog-actions">
          <button type="button" class="menu_button" data-apilog-settings hidden>设定 API</button>
          <button type="button" class="menu_button" data-apilog-export-one>汇出这笔</button>
          <button type="button" class="menu_button" data-apilog-export-all>汇出全部</button>
          <button type="button" class="menu_button" data-apilog-clear>清空</button>
          <button type="button" class="menu_button" data-apilog-close aria-label="关闭">✕</button>
        </span>
      </header>
      <div class="bs-bt-apilog-main">
        <nav class="bs-bt-apilog-list" data-apilog-list></nav>
        <div class="bs-bt-apilog-detail" data-apilog-detail></div>
      </div>
    </div>`;
  document.body.appendChild(root);

  root.addEventListener('click', async (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest('[data-apilog-close]')) {
      closeApiLogViewer();
      return;
    }
    if (target.closest('[data-apilog-settings]')) {
      closeApiLogViewer();
      settingsHandler?.();
      return;
    }
    const item = target.closest('[data-apilog-id]');
    if (item) {
      selectedId = Number(item.getAttribute('data-apilog-id'));
      render(root);
      return;
    }
    const copyButton = target.closest('[data-apilog-copy]');
    if (copyButton) {
      // 复制钮在 summary 里：别让它顺便把区块收合
      event.preventDefault();
      const pre = copyButton.closest('details')?.querySelector('pre');
      const ok = await copyText(pre?.textContent || '');
      copyButton.textContent = ok ? '已复制' : '复制失败';
      setTimeout(() => { copyButton.textContent = '复制'; }, 1500);
      return;
    }
    if (target.closest('[data-apilog-export-one]')) {
      const call = getApiLogCall(selectedId);
      if (!call) return;
      if (typeof globalThis.confirm === 'function' && !globalThis.confirm(EXPORT_NOTICE)) return;
      downloadText(exportFilename(call), buildApiLogExport([call], { version: await loadVersion() }));
      return;
    }
    if (target.closest('[data-apilog-export-all]')) {
      if (!getApiLogCalls().length) return;
      if (typeof globalThis.confirm === 'function' && !globalThis.confirm(EXPORT_NOTICE)) return;
      downloadText(exportFilename(null), buildApiLogExport(getApiLogCalls(), { version: await loadVersion() }));
      return;
    }
    if (target.closest('[data-apilog-clear]')) {
      clearApiLog();
      selectedId = 0;
    }
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeApiLogViewer();
  });
  return root;
}

/** 插件版本号写进汇出档，作者一看就知道是哪一版 */
async function loadVersion() {
  if (version) return version;
  try {
    const manifest = await fetch(new URL('../manifest.json', import.meta.url)).then((response) => response.json());
    version = String(manifest?.version || '');
  } catch {}
  return version;
}

export function setApiLogSettingsHandler(handler) {
  settingsHandler = typeof handler === 'function' ? handler : null;
}

function fitApiLogViewport() {
  const root = document.getElementById(ROOT_ID);
  if (!root || root.hidden) return;
  const viewport = window.visualViewport;
  // Give the percentage-height dialog a definite containing height, including
  // when the browser toolbar or the keyboard changes the visible viewport.
  Object.assign(root.style, {
    top: (viewport?.offsetTop || 0) + 'px',
    left: (viewport?.offsetLeft || 0) + 'px',
    width: (viewport?.width || window.innerWidth) + 'px',
    height: (viewport?.height || window.innerHeight) + 'px',
  });
}

export function openApiLogViewer(id = 0) {
  const root = ensureRoot();
  const settingsButton = root.querySelector('[data-apilog-settings]');
  if (settingsButton) settingsButton.hidden = !settingsHandler;
  const calls = getApiLogCalls();
  selectedId = Number(id) || (getApiLogCall(selectedId) ? selectedId : (calls[0]?.id || 0));
  if (!unsubscribe) unsubscribe = subscribeApiLog(() => { if (!root.hidden) render(root); });
  root.hidden = false;
  if (root.popover === 'manual' && !root.matches(':popover-open')) root.showPopover();
  fitApiLogViewport();
  window.addEventListener('resize', fitApiLogViewport);
  window.visualViewport?.addEventListener('resize', fitApiLogViewport);
  window.visualViewport?.addEventListener('scroll', fitApiLogViewport);
  if (failureToast) {
    try {
      globalThis.toastr?.clear?.(failureToast);
    } catch {}
    failureToast = null;
  }
  loadVersion();
  render(root);
  root.querySelector('.bs-bt-apilog-dialog')?.focus?.({ preventScroll: true });
}

export function closeApiLogViewer() {
  const root = document.getElementById(ROOT_ID);
  if (root?.popover === 'manual' && root.matches(':popover-open')) root.hidePopover();
  if (root) root.hidden = true;
  window.removeEventListener('resize', fitApiLogViewport);
  window.visualViewport?.removeEventListener('resize', fitApiLogViewport);
  window.visualViewport?.removeEventListener('scroll', fitApiLogViewport);
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
}

/**
 * 流程失败的提示：错误带着日志编号时，提示里多一句「点此查看」，点了直接打开那一笔，
 * 并且停留久一点，免得还没看清楚就消失。使用者自己终止的照旧是警告。
 */
export function toastApiFailure(error, { warning = false } = {}) {
  const message = String(error?.message || error);
  const logId = Number(error?.bsApiLogId) || 0;
  const toastr = globalThis.toastr;
  if (!logId) {
    if (warning) toastr?.warning?.(message, '[BS BioTracker]');
    else toastr?.error?.(message, '[BS BioTracker]');
    return;
  }
  const options = {
    timeOut: 15000,
    extendedTimeOut: 10000,
    onclick: () => openApiLogViewer(logId),
  };
  const text = `${message}（点此查看 API 日志）`;
  failureToast = warning
    ? toastr?.warning?.(text, '[BS BioTracker]', options)
    : toastr?.error?.(text, '[BS BioTracker]', options);
}
