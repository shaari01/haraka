// تحوّل الشكل (رسالة 2 ديسمبر): الحروف أو الصورة تنساب بحوافها من شكل إلى شكل، لا جزيئات تطير.
// الطريقة: حقل مسافة موقَّع لكل شكل (موجب خارجه، سالب داخله)، ثم المزج بين الحقلين مع الزمن.
// اللون: لون أقرب بكسل من داخل كل شكل، ممزوجًا بالنسبة نفسها.

const INF = 1e20;

/** مسافة إقليدية مربعة أحادية البعد (Felzenszwalb) مع رقم أقرب نقطة */
function edt1d(f, n, d, idx, v, z) {
  let k = 0;
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s;
    do { const p = v[k]; s = (f[q] + q * q - (f[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k]) k--; else break; } while (k >= 0);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const p = v[k];
    d[q] = (q - p) * (q - p) + f[p];
    idx[q] = p;
  }
}

/**
 * لكل بكسل: مربع المسافة إلى أقرب بكسل «مزروع» (seed = true) ورقمه.
 * يعيد { dist: Float32Array, near: Int32Array }
 */
export function distanceTransform(seed, W, H) {
  const N = W * H, dist = new Float32Array(N), near = new Int32Array(N);
  const rowOf = new Int32Array(N);
  const n = Math.max(W, H);
  const f = new Float64Array(n), d = new Float64Array(n), ix = new Int32Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  // الأعمدة
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) f[y] = seed[y * W + x] ? 0 : INF;
    edt1d(f, H, d, ix, v, z);
    for (let y = 0; y < H; y++) { dist[y * W + x] = d[y]; rowOf[y * W + x] = ix[y]; }
  }
  // الصفوف
  for (let y = 0; y < H; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) f[x] = dist[o + x];
    edt1d(f, W, d, ix, v, z);
    for (let x = 0; x < W; x++) {
      const cx = ix[x];
      dist[o + x] = d[x];
      near[o + x] = d[x] >= INF / 2 ? -1 : rowOf[o + cx] * W + cx;
    }
  }
  return { dist, near };
}

/**
 * حقل الشكل من بيانات RGBA: المسافة الموقّعة بالبكسل، ولون كل بكسل (لون أقرب بكسل داخل الشكل).
 * يعيد null إن كان الشكل فارغًا.
 */
export function shapeField(rgba, W, H, cut = 128) {
  const N = W * H, inside = new Uint8Array(N), outside = new Uint8Array(N);
  let any = false;
  for (let i = 0; i < N; i++) { const a = rgba[i * 4 + 3] >= cut; inside[i] = a ? 1 : 0; outside[i] = a ? 0 : 1; any ||= a; }
  if (!any) return null;
  const toIn = distanceTransform(inside, W, H); // المسافة إلى الشكل
  const toOut = distanceTransform(outside, W, H); // المسافة إلى خارجه
  const sdf = new Float32Array(N), col = new Uint8ClampedArray(N * 3);
  for (let i = 0; i < N; i++) {
    sdf[i] = inside[i] ? -(Math.sqrt(toOut.dist[i]) - 0.5) : Math.sqrt(toIn.dist[i]) - 0.5;
    const j = inside[i] ? i : toIn.near[i];
    const a = rgba[j * 4 + 3] || 255;
    // لون غير مضروب في الشفافية
    col[i * 3] = Math.min(255, rgba[j * 4] * 255 / a);
    col[i * 3 + 1] = Math.min(255, rgba[j * 4 + 1] * 255 / a);
    col[i * 3 + 2] = Math.min(255, rgba[j * 4 + 2] * 255 / a);
  }
  return { sdf, col, W, H };
}

/** إطار التحوّل عند p (0..1) في out (RGBA). soft: عرض الحافة الناعمة بالبكسل */
export function mixFields(A, B, p, out, soft = 1) {
  const N = A.W * A.H, q = 1 - p;
  for (let i = 0; i < N; i++) {
    const s = q * A.sdf[i] + p * B.sdf[i];
    let a = 0.5 - s / (2 * soft);
    a = a <= 0 ? 0 : a >= 1 ? 1 : a;
    const o = i * 4;
    out[o] = q * A.col[i * 3] + p * B.col[i * 3];
    out[o + 1] = q * A.col[i * 3 + 1] + p * B.col[i * 3 + 1];
    out[o + 2] = q * A.col[i * 3 + 2] + p * B.col[i * 3 + 2];
    out[o + 3] = a * 255;
  }
  return out;
}

/** صندوق الهدف داخل إحداثيات العنصر الأول: مساحة مساوية ومتوسَّط على المركز */
export function targetBox(w, h, tw, th) {
  const f = Math.sqrt((w * h) / Math.max(1, tw * th));
  const bw = tw * f, bh = th * f;
  return { x: (w - bw) / 2, y: (h - bh) / 2, w: bw, h: bh, f };
}

// ——— الرسم على المتصفح ———
const cache = new WeakMap(); // layer -> { key, A, B, W, H, box, k }
function canvas(i) { canvas.c ||= []; return (canvas.c[i] ||= document.createElement('canvas')); }

/**
 * يرسم التحوّل في c (تحويله الحالي = إحداثيات العنصر الأول).
 * raster(ctx) يرسم الأول في 0..w، 0..h؛ target.raster يرسم الثاني في 0..tw، 0..th.
 */
export function drawShapeMorph(c, { layer, w, h, p, raster, target, m, quality = 1, key = '' }) {
  if (typeof document === 'undefined') return false;
  const box = targetBox(w, h, target.w, target.h);
  const ux = Math.min(0, box.x), uy = Math.min(0, box.y);
  const uw = Math.max(w, box.x + box.w) - ux, uh = Math.max(h, box.y + box.h) - uy;
  const pad = Math.max(uw, uh) * 0.04;
  const X = ux - pad, Y = uy - pad, UW = uw + pad * 2, UH = uh + pad * 2;
  const onScreen = Math.hypot(m[0], m[1]) || 1;
  const maxPx = quality > 1 ? 900 : 480;
  const k = Math.min(onScreen, maxPx / Math.max(UW, UH));
  const W = Math.max(8, Math.round(UW * k)), H = Math.max(8, Math.round(UH * k));
  const ck = `${key}|${W}x${H}|${Math.round(target.w)}x${Math.round(target.h)}|${Math.round(w)}x${Math.round(h)}`;
  let st = cache.get(layer);
  if (!st || st.key !== ck) {
    const ca = canvas(0), cb = canvas(1);
    for (const cv of [ca, cb]) { cv.width = W; cv.height = H; }
    const ga = ca.getContext('2d', { willReadFrequently: true }), gb = cb.getContext('2d', { willReadFrequently: true });
    ga.setTransform(k, 0, 0, k, -X * k, -Y * k); ga.clearRect(X, Y, UW, UH); raster(ga);
    gb.setTransform(k * box.f, 0, 0, k * box.f, (box.x - X) * k, (box.y - Y) * k); gb.clearRect(-1e5, -1e5, 2e5, 2e5); target.raster(gb);
    const A = shapeField(ga.getImageData(0, 0, W, H).data, W, H);
    const B = shapeField(gb.getImageData(0, 0, W, H).data, W, H);
    if (!A || !B) return false;
    st = { key: ck, A, B, img: new ImageData(W, H) };
    cache.set(layer, st);
  }
  const ease = p * p * (3 - 2 * p);
  mixFields(st.A, st.B, ease, st.img.data, 0.75);
  const out = canvas(2);
  out.width = W; out.height = H;
  out.getContext('2d').putImageData(st.img, 0, 0);
  const t0 = c.getTransform();
  // في البداية والنهاية: الشكل الأصلي الحاد يظهر بالتدريج بدل النسخة المصغرة
  const edge = 0.08;
  c.save();
  if (p < edge) { c.save(); c.globalAlpha *= 1 - p / edge; raster(c); c.restore(); c.globalAlpha *= p / edge; }
  else if (p > 1 - edge) {
    const g = (p - (1 - edge)) / edge;
    c.save(); c.globalAlpha *= g; c.transform(box.f, 0, 0, box.f, box.x, box.y); target.raster(c); c.restore();
    c.globalAlpha *= 1 - g;
  }
  c.setTransform(t0);
  c.imageSmoothingQuality = 'high';
  c.drawImage(out, X, Y, UW, UH);
  c.restore();
  return true;
}
