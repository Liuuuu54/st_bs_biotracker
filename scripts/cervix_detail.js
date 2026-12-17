import { CERVIX_DETAIL_CANVAS, getCervicalSealStage } from './uterus_cervix_detail.js';

const labels = { intact: '黏液栓完整', thinning: '宫颈黏液增多', loosened: '黏液栓松脱', shed: '黏液栓已脱落' };

// 宫颈特写只读子宫图的可见投影。黏液栓与宫口扩张是两回事。
export function describeCervix(layout) {
  const seal = layout?.gestationView?.cervicalSeal;
  if (!Number.isFinite(seal)) return '';
  if (layout.extensionSeal) return '延产封口';
  return labels[getCervicalSealStage(seal)] || '';
}

export function mountCervixDetail(host, layout, renderer, closeCards, state) {
  const label = describeCervix(layout);
  if (!label) {
    state.open = false;
    return;
  }
  host.insertAdjacentHTML('beforeend', `<button type="button" data-cervix-zoom aria-label="宫颈特写，${label}" title="宫颈特写 · ${label}" aria-expanded="false" aria-controls="bs-bt-cervix-detail">
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="7" cy="7" r="5"/><path d="M11 11l5 5M4 7h6M7 4v6"/></svg>
  </button>
  <figure id="bs-bt-cervix-detail" hidden>
    <canvas width="${CERVIX_DETAIL_CANVAS.width}" height="${CERVIX_DETAIL_CANVAS.height}" role="img" aria-label="宫颈局部，${label}"></canvas>
    <figcaption>${label}</figcaption>
  </figure>`);
  const button = host.querySelector('[data-cervix-zoom]');
  const figure = host.querySelector('#bs-bt-cervix-detail');
  function setOpen(open) {
    if (open === !figure.hidden) return;
    if (open) closeCards();
    state.open = open;
    figure.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    renderer.setCervixDetail(open ? figure.querySelector('canvas').getContext('2d') : null);
  }
  if (state.open) setOpen(true);
  button.addEventListener('click', () => setOpen(figure.hidden));
  host.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || figure.hidden) return;
    event.stopPropagation();
    setOpen(false);
    button.focus();
  });
  host.addEventListener('click', event => {
    if (!button.contains(event.target)) setOpen(false);
  });
}
