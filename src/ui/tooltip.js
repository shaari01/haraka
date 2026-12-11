import { oneWord } from './uicons.js';
// تلميح الأداة: ضغطة مطولة باللمس أو القلم تُظهر اسم الزر دون تنفيذه، ومع الفأرة يظهر التلميح عند المرور.
let installed = false;
const SKIP = '.m-layer, .lp-row, .ppt-row, input, textarea, select';

export function installTooltips(root = document) {
  if (installed) return;
  installed = true;
  let tip = null, timer = null, start = null, shownAt = 0;
  const hide = () => { tip?.remove(); tip = null; };
  const labelOf = (el) => el.getAttribute('aria-label') || el.getAttribute('title') || '';
  const show = (el) => {
    const text = oneWord(el, labelOf(el));
    if (!text) return;
    hide();
    tip = document.createElement('div');
    tip.className = 'tip';
    tip.setAttribute('role', 'tooltip');
    tip.dataset.testid = 'tooltip';
    tip.textContent = text;
    document.body.append(tip);
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, hh = tip.offsetHeight;
    let top = r.top - hh - 8;
    if (top < 6) top = r.bottom + 8;
    tip.style.left = Math.max(6, Math.min(window.innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px';
    tip.style.top = top + 'px';
    shownAt = Date.now();
    navigator.vibrate?.(8);
    setTimeout(hide, 1800);
  };
  root.addEventListener('pointerdown', (e) => {
    hide(); shownAt = 0;
    if (e.pointerType === 'mouse') return;
    const el = e.target.closest?.('button, [role="button"], [role="tab"]');
    if (!el || el.closest(SKIP) || !labelOf(el)) return;
    start = { x: e.clientX, y: e.clientY, el };
    clearTimeout(timer);
    timer = setTimeout(() => { if (start?.el === el) show(el); }, 520);
  }, true);
  root.addEventListener('pointermove', (e) => { if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) { clearTimeout(timer); start = null; } }, true);
  const end = () => { clearTimeout(timer); start = null; };
  root.addEventListener('pointerup', end, true);
  root.addEventListener('pointercancel', end, true);
  // الضغطة المطولة لا تنفذ الزر
  root.addEventListener('click', (e) => { if (shownAt && Date.now() - shownAt < 6000 && e.target.closest?.('button, [role="button"], [role="tab"]')) { e.preventDefault(); e.stopImmediatePropagation(); hide(); shownAt = 0; } }, true);
  root.addEventListener('contextmenu', (e) => { if (e.pointerType !== 'mouse' && e.target.closest?.('button') && !e.target.closest('.fr-th')) e.preventDefault(); }, true);
  window.addEventListener('scroll', hide, true);
}
