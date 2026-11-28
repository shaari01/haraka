// ضبط الصور ومؤثرات الطبقات (المرحلة 4). كلها خصائص قابلة للتحريك بالمفاتيح.
import { PROPS, PROP_KEYS } from './project.js';
import { hexToRgb } from './math.js';

// ضبط الصورة
const ADJUST = {
  contrast: { label: 'التباين', def: 1, step: 0.01, min: 0, max: 3, pct: true, group: 'adjust' },
  saturation: { label: 'التشبع', def: 1, step: 0.01, min: 0, max: 3, pct: true, group: 'adjust' },
  temperature: { label: 'حرارة اللون', def: 0, step: 1, min: -100, max: 100, unit: '', group: 'adjust' },
  clarity: { label: 'الوضوح', def: 0, step: 1, min: 0, max: 100, unit: '', group: 'adjust' },
  curveShadows: { label: 'المنحنى: الظلال', def: 0, step: 1, min: -100, max: 100, unit: '', group: 'adjust' },
  curveMids: { label: 'المنحنى: الوسط', def: 0, step: 1, min: -100, max: 100, unit: '', group: 'adjust' },
  curveHighlights: { label: 'المنحنى: الإضاءات', def: 0, step: 1, min: -100, max: 100, unit: '', group: 'adjust' }
};

// مؤثرات الطبقة: لكل مؤثر خاصية «القوة» (0 = مطفأ) وإعداداته
export const EFFECTS = [
  { id: 'shadow', label: 'ظل ساقط', on: 'shadowOpacity', def: 0.6, props: {
    shadowOpacity: { label: 'القوة', def: 0, step: 0.01, min: 0, max: 1, pct: true },
    shadowDist: { label: 'المسافة', def: 20, step: 1, min: 0, max: 300, unit: 'px' },
    shadowAngle: { label: 'الزاوية', def: 135, step: 1, min: -360, max: 360, unit: '°' },
    shadowBlur: { label: 'النعومة', def: 16, step: 1, min: 0, max: 200, unit: 'px' },
    shadowColor: { label: 'اللون', def: '#000000', type: 'color' } } },
  { id: 'innerShadow', label: 'ظل داخلي', on: 'innerShadowOpacity', def: 0.6, props: {
    innerShadowOpacity: { label: 'القوة', def: 0, step: 0.01, min: 0, max: 1, pct: true },
    innerShadowDist: { label: 'المسافة', def: 10, step: 1, min: 0, max: 200, unit: 'px' },
    innerShadowAngle: { label: 'الزاوية', def: 135, step: 1, min: -360, max: 360, unit: '°' },
    innerShadowBlur: { label: 'النعومة', def: 12, step: 1, min: 0, max: 200, unit: 'px' },
    innerShadowColor: { label: 'اللون', def: '#000000', type: 'color' } } },
  { id: 'outerGlow', label: 'توهج خارجي', on: 'glowOpacity', def: 0.8, props: {
    glowOpacity: { label: 'القوة', def: 0, step: 0.01, min: 0, max: 1, pct: true },
    glowSize: { label: 'الحجم', def: 24, step: 1, min: 0, max: 200, unit: 'px' },
    glowColor: { label: 'اللون', def: '#ffe680', type: 'color' } } },
  { id: 'innerGlow', label: 'توهج داخلي', on: 'innerGlowOpacity', def: 0.8, props: {
    innerGlowOpacity: { label: 'القوة', def: 0, step: 0.01, min: 0, max: 1, pct: true },
    innerGlowSize: { label: 'الحجم', def: 20, step: 1, min: 0, max: 200, unit: 'px' },
    innerGlowColor: { label: 'اللون', def: '#ffffff', type: 'color' } } },
  { id: 'gradient', label: 'تدرج لوني', on: 'gradOpacity', def: 0.7, props: {
    gradOpacity: { label: 'القوة', def: 0, step: 0.01, min: 0, max: 1, pct: true },
    gradAngle: { label: 'الزاوية', def: 90, step: 1, min: -360, max: 360, unit: '°' },
    gradColor1: { label: 'اللون الأول', def: '#C98BD9', type: 'color' },
    gradColor2: { label: 'اللون الثاني', def: '#3aa0ff', type: 'color' } } },
  { id: 'texture', label: 'نقش', on: 'texOpacity', def: 0.5, props: {
    texOpacity: { label: 'القوة', def: 0, step: 0.01, min: 0, max: 1, pct: true },
    texScale: { label: 'الحجم', def: 6, step: 1, min: 2, max: 60, unit: 'px' } } },
  { id: 'bevel', label: 'شطف ونقش بارز', on: 'bevelDepth', def: 0.6, props: {
    bevelDepth: { label: 'العمق', def: 0, step: 0.01, min: 0, max: 1, pct: true },
    bevelSize: { label: 'الحجم', def: 8, step: 1, min: 1, max: 100, unit: 'px' },
    bevelAngle: { label: 'زاوية الضوء', def: 135, step: 1, min: -360, max: 360, unit: '°' } } },
  { id: 'fill', label: 'تعبئة لونية', on: 'tintAmount', def: 0.8, props: {} }, // تستعمل اللون وقوته الموجودين
  { id: 'stroke', label: 'حد', on: 'strokeOpacity', def: 1, props: {
    strokeOpacity: { label: 'القوة', def: 0, step: 0.01, min: 0, max: 1, pct: true },
    strokeWidth: { label: 'السُّمك', def: 6, step: 0.5, min: 0, max: 60, unit: 'px' },
    strokeColor: { label: 'اللون', def: '#ffffff', type: 'color' } } }
];
export const TEXTURES = [['noise', 'حبيبات'], ['lines', 'خطوط'], ['dots', 'نقاط'], ['canvas', 'قماش']];
export const BLENDS = [['normal', 'عادي'], ['multiply', 'ضرب'], ['screen', 'شاشة'], ['overlay', 'تراكب'], ['darken', 'تغميق'], ['lighten', 'تفتيح'], ['color-dodge', 'تفتيح لوني'], ['color-burn', 'حرق لوني'], ['hard-light', 'ضوء قاسٍ'], ['soft-light', 'ضوء ناعم'], ['difference', 'فرق'], ['exclusion', 'استبعاد'], ['hue', 'تدرج اللون'], ['saturation', 'التشبع'], ['color', 'اللون'], ['luminosity', 'الإضاءة']];

for (const [k, d] of Object.entries(ADJUST)) PROPS[k] = d;
for (const e of EFFECTS) for (const [k, d] of Object.entries(e.props)) PROPS[k] = { unit: '', ...d, group: 'fx', fx: e.id };
for (const k of Object.keys(PROPS)) if (!PROP_KEYS.includes(k)) PROP_KEYS.push(k);
export const ADJUST_KEYS = Object.keys(ADJUST);

const near = (a, b) => Math.abs(a - b) < 1e-4;
export function hasAdjust(s) { return !near(s.contrast, 1) || !near(s.saturation, 1) || s.temperature || s.clarity || s.curveShadows || s.curveMids || s.curveHighlights; }
export function hasEffects(s) { return s.shadowOpacity > 0.001 || s.innerShadowOpacity > 0.001 || s.glowOpacity > 0.001 || s.innerGlowOpacity > 0.001 || s.gradOpacity > 0.001 || s.texOpacity > 0.001 || s.bevelDepth > 0.001 || (s.strokeOpacity > 0.001 && s.strokeWidth > 0); }

// ——— مرشحات SVG للحرارة والمنحنيات والوضوح (تُستعمل عبر ctx.filter = url(#id)) ———
let svgRoot = null;
const filterCache = new Map();
/** جدول المنحنى: ظلال ووسط وإضاءات (-100..100) */
export function curveTable(sh, mid, hi, n = 17) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1);
    // ثلاث نقاط تحكم عند 0.25 و0.5 و0.75
    const bump = (c, v) => v / 100 * 0.25 * Math.max(0, 1 - Math.abs(x - c) / 0.25);
    out.push(Math.max(0, Math.min(1, x + bump(0.25, sh) + bump(0.5, mid) + bump(0.75, hi))));
  }
  return out;
}
export function adjustFilterCss(s) {
  const parts = [];
  if (!near(s.contrast, 1)) parts.push(`contrast(${s.contrast.toFixed(3)})`);
  if (!near(s.saturation, 1)) parts.push(`saturate(${s.saturation.toFixed(3)})`);
  const T = Math.round(s.temperature || 0), C = Math.round(s.clarity || 0);
  const cs = Math.round(s.curveShadows || 0), cm = Math.round(s.curveMids || 0), chh = Math.round(s.curveHighlights || 0);
  if ((T || C || cs || cm || chh) && typeof document !== 'undefined') {
    const id = svgFilter(T, C, cs, cm, chh);
    if (id) parts.push(`url(#${id})`);
  }
  return parts;
}
function svgFilter(T, C, cs, cm, ch) {
  const key = `hf_${T}_${C}_${cs}_${cm}_${ch}`.replace(/-/g, 'm');
  if (filterCache.has(key)) return key;
  if (!svgRoot) {
    svgRoot = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgRoot.setAttribute('width', '0'); svgRoot.setAttribute('height', '0');
    svgRoot.style.position = 'absolute';
    svgRoot.setAttribute('aria-hidden', 'true');
    document.body.append(svgRoot);
  }
  if (filterCache.size > 300) { const [k0, el] = filterCache.entries().next().value; el.remove(); filterCache.delete(k0); }
  const t = T / 100;
  const r = 1 + 0.25 * t, b = 1 - 0.25 * t, g = 1 + 0.04 * t;
  const table = curveTable(cs, cm, ch).map((v) => v.toFixed(4)).join(' ');
  const k = C / 100 * 0.9;
  const f = document.createElementNS('http://www.w3.org/2000/svg', 'filter');
  f.setAttribute('id', key);
  f.setAttribute('color-interpolation-filters', 'sRGB');
  f.innerHTML = `
    <feColorMatrix type="matrix" values="${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0" result="a"/>
    <feComponentTransfer in="a" result="c"><feFuncR type="table" tableValues="${table}"/><feFuncG type="table" tableValues="${table}"/><feFuncB type="table" tableValues="${table}"/></feComponentTransfer>
    ${C ? `<feConvolveMatrix in="c" order="3" preserveAlpha="true" kernelMatrix="0 ${-k} 0 ${-k} ${1 + 4 * k} ${-k} 0 ${-k} 0"/>` : ''}`;
  svgRoot.append(f);
  filterCache.set(key, f);
  return key;
}

// ——— النقوش ———
const texCache = new Map();
function texturePattern(ctx, type, size) {
  const key = type + size;
  let c = texCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    const n = Math.max(8, Math.round(size * 8));
    c.width = c.height = n;
    const g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, n, n);
    if (type === 'noise') {
      const d = g.getImageData(0, 0, n, n);
      let seed = 7;
      for (let i = 0; i < d.data.length; i += 4) { seed = (seed * 16807) % 2147483647; const v = 60 + (seed % 140); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; }
      g.putImageData(d, 0, 0);
    } else if (type === 'lines') {
      g.strokeStyle = '#202020'; g.lineWidth = Math.max(1, size / 3);
      for (let y = 0; y < n; y += size) { g.beginPath(); g.moveTo(0, y); g.lineTo(n, y); g.stroke(); }
    } else if (type === 'dots') {
      g.fillStyle = '#202020';
      for (let y = size / 2; y < n; y += size) for (let x = size / 2; x < n; x += size) { g.beginPath(); g.arc(x, y, size / 4, 0, 7); g.fill(); }
    } else {
      g.strokeStyle = 'rgba(40,40,40,.7)'; g.lineWidth = 1;
      for (let i = 0; i < n; i += 2) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, n); g.stroke(); g.beginPath(); g.moveTo(0, i + 1); g.lineTo(n, i + 1); g.stroke(); }
    }
    texCache.set(key, c);
  }
  return ctx.createPattern(c, 'repeat');
}

const rgba = (hex, a) => { const [r, g, b] = hexToRgb(hex || '#000000'); return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`; };
function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const pool = [];
function scratch(i, w, h) { let c = pool[i]; if (!c) c = pool[i] = newCanvas(w, h); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.filter = 'none'; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h); return c; }

/** ظل أو توهج داخلي: لون في الداخل عند الحواف، مزاح بـ (dx,dy) */
function innerPass(A, color, alpha, dx, dy, blur) {
  const w = A.width, h = A.height;
  const B = scratch(1, w, h), b = B.getContext('2d');
  b.fillStyle = color; b.fillRect(0, 0, w, h);
  b.globalCompositeOperation = 'destination-out';
  b.filter = blur > 0.2 ? `blur(${blur.toFixed(2)}px)` : 'none';
  b.drawImage(A, dx, dy);
  const a = A.getContext('2d');
  a.save(); a.setTransform(1, 0, 0, 1, 0, 0);
  a.globalCompositeOperation = 'source-atop'; a.globalAlpha = alpha;
  a.drawImage(B, 0, 0);
  a.restore();
}

/**
 * يطبّق مؤثرات الطبقة على اللوح A (فيه الطبقة مرسومة بحجم المخرج) ويعيد مرشح CSS للرسم النهائي (الظل والتوهج الخارجي).
 * k: مقياس البكسل (من وحدات المشروع إلى المخرج)، m: مصفوفة الطبقة، w,h: حجمها المحلي
 */
export function applyLayerEffects(A, s, k, m, w, h, layer) {
  const a = A.getContext('2d');
  a.setTransform(1, 0, 0, 1, 0, 0);
  // التدرج اللوني
  if (s.gradOpacity > 0.001) {
    const ang = (s.gradAngle || 0) * Math.PI / 180;
    const cx = m[0] * w / 2 + m[2] * h / 2 + m[4], cy = m[1] * w / 2 + m[3] * h / 2 + m[5];
    const R = Math.hypot(m[0] * w, m[1] * w, m[2] * h, m[3] * h) / 2;
    const gr = a.createLinearGradient(cx - Math.cos(ang) * R, cy - Math.sin(ang) * R, cx + Math.cos(ang) * R, cy + Math.sin(ang) * R);
    gr.addColorStop(0, s.gradColor1); gr.addColorStop(1, s.gradColor2);
    a.save(); a.globalCompositeOperation = 'source-atop'; a.globalAlpha = s.gradOpacity; a.fillStyle = gr; a.fillRect(0, 0, A.width, A.height); a.restore();
  }
  // النقش
  if (s.texOpacity > 0.001) {
    const C = scratch(2, A.width, A.height), c = C.getContext('2d');
    c.fillStyle = texturePattern(c, layer?.texture || 'noise', Math.max(2, Math.round(s.texScale * k)));
    c.fillRect(0, 0, C.width, C.height);
    c.globalCompositeOperation = 'destination-in'; c.drawImage(A, 0, 0);
    a.save(); a.globalCompositeOperation = 'overlay'; a.globalAlpha = s.texOpacity; a.drawImage(C, 0, 0); a.restore();
  }
  // شطف ونقش بارز: ضوء من جهة وظل من الأخرى
  if (s.bevelDepth > 0.001) {
    const ang = (s.bevelAngle || 135) * Math.PI / 180, d = Math.max(1, s.bevelSize * k * 0.5);
    innerPass(A, '#ffffff', s.bevelDepth * 0.8, Math.cos(ang) * d, Math.sin(ang) * d, s.bevelSize * k * 0.4);
    innerPass(A, '#000000', s.bevelDepth * 0.7, -Math.cos(ang) * d, -Math.sin(ang) * d, s.bevelSize * k * 0.4);
  }
  if (s.innerShadowOpacity > 0.001) {
    const ang = (s.innerShadowAngle || 0) * Math.PI / 180, d = s.innerShadowDist * k;
    innerPass(A, s.innerShadowColor, s.innerShadowOpacity, Math.cos(ang) * d, Math.sin(ang) * d, s.innerShadowBlur * k * 0.5);
  }
  if (s.innerGlowOpacity > 0.001) innerPass(A, s.innerGlowColor, s.innerGlowOpacity, 0, 0, s.innerGlowSize * k * 0.5);
  // الحد: يُرسم خلف الطبقة بنسخ مزاحة حولها
  if (s.strokeOpacity > 0.001 && s.strokeWidth > 0) {
    const r = s.strokeWidth * k;
    const S = scratch(3, A.width, A.height), g = S.getContext('2d');
    const steps = Math.max(12, Math.min(48, Math.round(r * 3)));
    for (let i = 0; i < steps; i++) { const t = i / steps * Math.PI * 2; g.drawImage(A, Math.cos(t) * r, Math.sin(t) * r); }
    g.globalCompositeOperation = 'source-in'; g.fillStyle = rgba(s.strokeColor, 1); g.fillRect(0, 0, S.width, S.height);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    const T = scratch(4, A.width, A.height), tt = T.getContext('2d');
    tt.globalAlpha = s.strokeOpacity; tt.drawImage(S, 0, 0); tt.globalAlpha = 1; tt.drawImage(A, 0, 0);
    a.save(); a.clearRect(0, 0, A.width, A.height); a.drawImage(T, 0, 0); a.restore();
  }
  // الظل الساقط والتوهج الخارجي: مرشحات عند الرسم النهائي
  const out = [];
  if (s.glowOpacity > 0.001) { const r = (s.glowSize * k / 2).toFixed(2); out.push(`drop-shadow(0 0 ${r}px ${rgba(s.glowColor, s.glowOpacity)})`, `drop-shadow(0 0 ${(r / 2).toFixed(2)}px ${rgba(s.glowColor, s.glowOpacity)})`); }
  if (s.shadowOpacity > 0.001) {
    const ang = (s.shadowAngle || 0) * Math.PI / 180, d = s.shadowDist * k;
    out.push(`drop-shadow(${(Math.cos(ang) * d).toFixed(2)}px ${(Math.sin(ang) * d).toFixed(2)}px ${(s.shadowBlur * k / 2).toFixed(2)}px ${rgba(s.shadowColor, s.shadowOpacity)})`);
  }
  return out;
}
