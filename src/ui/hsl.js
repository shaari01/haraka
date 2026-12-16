// اللون بثلاثة أشرطة رفيعة (الرسالة 4، البند 3): درجة اللون والتشبع والإضاءة، ملوّنة حيًا، مع مربع صغير.
// المربع يفتح إدخال HEX على اللابتوب فقط. لا دوائر ولا ألوان محفوظة.
import { h } from './dom.js';
import { isLaptop } from './uimode.js';

export function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0xffffff;
  const r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let hh = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    hh = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    hh *= 60;
  }
  return [Math.round(hh), Math.round(s * 100), Math.round(l * 100)];
}

export function hslToHex(hh, s, l) {
  s /= 100; l /= 100;
  const k = (n) => (n + hh / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return '#' + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/**
 * ثلاثة أشرطة للّون. onInput أثناء السحب، وonChange عند الإفلات.
 * يعيد عنصرًا له set(hex) لتحديث القيمة من الخارج.
 */
export function hslPicker(value, onInput, onChange, { label = 'اللون' } = {}) {
  let [H, S, L] = hexToHsl(value);
  const sw = h('button.hsl-sw', { type: 'button', 'aria-label': label, title: label });
  const mk = (name, max) => h('input.hsl-r', { type: 'range', min: 0, max, step: 1, 'aria-label': name, dataset: { hsl: name } });
  const rh = mk('درجة', 360), rs = mk('تشبع', 100), rl = mk('إضاءة', 100);
  const box = h('div.hsl', { 'data-testid': 'hsl' }, sw, h('div.hsl-rows', rh, rs, rl));
  const hex = () => hslToHex(H, S, L);
  const paint = () => {
    rh.value = H; rs.value = S; rl.value = 100 - L; // الدرجة من الفاتح (يمين) إلى القاتم
    rh.style.background = `linear-gradient(to left, ${[0, 60, 120, 180, 240, 300, 360].map((d) => `hsl(${d} ${S}% ${L}%)`).join(',')})`;
    rs.style.background = `linear-gradient(to left, hsl(${H} 0% ${L}%), hsl(${H} 100% ${L}%))`;
    rl.style.background = `linear-gradient(to left, hsl(${H} ${S}% 100%), hsl(${H} ${S}% 50%), hsl(${H} ${S}% 0%))`;
    sw.style.background = hex();
  };
  const read = () => { H = +rh.value; S = +rs.value; L = 100 - +rl.value; paint(); };
  for (const r of [rh, rs, rl]) {
    r.addEventListener('input', () => { read(); onInput?.(hex()); });
    r.addEventListener('change', () => { read(); onChange?.(hex()); });
  }
  sw.addEventListener('click', () => {
    if (!isLaptop()) return; // HEX على اللابتوب فقط
    const inp = h('input.hsl-hex', { value: hex(), maxLength: 7, 'aria-label': 'HEX', dir: 'ltr' });
    sw.replaceWith(inp);
    inp.focus(); inp.select();
    const done = () => { const v = inp.value.trim(); if (/^#?[0-9a-f]{6}$/i.test(v)) { [H, S, L] = hexToHsl(v.startsWith('#') ? v : '#' + v); paint(); onChange?.(hex()); } inp.replaceWith(sw); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(); if (e.key === 'Escape') inp.replaceWith(sw); });
    inp.addEventListener('blur', done);
  });
  paint();
  box.set = (v) => { [H, S, L] = hexToHsl(v); paint(); };
  return box;
}

/** يستبدل كل حقل لون أصلي داخل root بالأشرطة الثلاثة (يبقى الحقل الأصلي مخفيًا ويتلقى القيم) */
export function upgradeColorInputs(root) {
  for (const inp of root.querySelectorAll('input[type=color]:not([data-hsl-done])')) {
    inp.dataset.hslDone = '1';
    const pick = hslPicker(inp.value,
      (v) => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); },
      (v) => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); },
      { label: inp.getAttribute('aria-label') || 'اللون' });
    inp.hidden = true;
    inp.after(pick);
    // تحديث المربع إن غيّر البرنامج القيمة (مثل تحريك المؤشر الزمني)
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    Object.defineProperty(inp, 'value', { configurable: true, get() { return desc.get.call(this); }, set(v) { desc.set.call(this, v); if (document.activeElement?.closest?.('.hsl') !== pick) pick.set(v); } });
  }
}
