// اختيار الواجهة: جوال (أضيق من 600)، تابلت (600–1199 أو شاشة لمس كبيرة)، لابتوب (1200 فأكثر مع فأرة)
// ويمكن تثبيت واجهة يدويًا من الإعدادات (يُحفظ في هذا الجهاز).
const KEY = 'haraka-ui';
const THEME = 'haraka-theme';
const listeners = new Set();

export function storedUi() { try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; } }
export function setStoredUi(v) { try { localStorage.setItem(KEY, v); } catch {} apply(); }
export function storedTheme() { try { return localStorage.getItem(THEME) || 'dark'; } catch { return 'dark'; } }
export function setStoredTheme(v) { try { localStorage.setItem(THEME, v); } catch {} apply(); }

export function detectUi(w = typeof window === 'undefined' ? 1280 : window.innerWidth, coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) {
  if (w < 600) return 'mobile';
  if (w < 1200) return 'tablet';
  return coarse ? 'tablet' : 'laptop';
}

function computeMode() {
  const s = storedUi();
  return s === 'auto' ? detectUi() : s;
}
// تُحسب مرة عند التحميل وتغيّر المقاس أو الإعداد، لا مع كل رسم (كانت تقرأ التخزين وmatchMedia عشرات المرات في الإطار)
export function uiMode() { return current || computeMode(); }

let current = null;
export function apply() {
  if (typeof document === 'undefined') return;
  const m = computeMode();
  const root = document.documentElement;
  root.classList.remove('ui-mobile', 'ui-tablet', 'ui-laptop');
  root.classList.add('ui-' + m);
  root.dataset.theme = storedTheme();
  if (m !== current) { current = m; for (const f of listeners) f(m); }
}
export function onUiChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export const isMobile = () => uiMode() === 'mobile';

apply();
if (typeof window !== 'undefined') window.addEventListener('resize', apply);
export const isLaptop = () => uiMode() === 'laptop';
