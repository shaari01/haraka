// العارض: يرسم إطار المشهد عند زمن t. نفس العارض للمعاينة والتصدير، فما تراه هو ما يُصدَّر.
import { getAsset, evalLayer, worldMatrix, isLayerActive, layerTime } from './project.js';
import { multiply, scale as mScale } from './math.js';
import { schedule, animState, applyClip } from './pptanim.js';
import { syncFrames } from './frames.js';
import { needsDeform, drawDeformed } from './fx3d.js';
import { hasAdjust, hasEffects, adjustFilterCss, applyLayerEffects } from './layerfx.js';
import { drawShapeMorph } from './shapemorph.js';
import { meshOffsets, meshMoved, buildWarp } from './meshwarp.js';
import { drawMesh } from './warp.js';

const layerRenderers = new Map(); // نوع العنصر -> دالة رسم خاصة (تضيفها المراحل اللاحقة)
const layerDecorators = []; // دوال تعدل طريقة رسم الطبقة (كشف الكتابة، التشويه...)
const sceneHooks = { camera: null, post: [] };

export function registerLayerRenderer(type, fn) { layerRenderers.set(type, fn); }
export const getLayerRenderer = (type) => layerRenderers.get(type);
export function registerDecorator(fn) { layerDecorators.push(fn); }
export function registerCamera(fn) { sceneHooks.camera = fn; }
export function registerPost(fn) { sceneHooks.post.push(fn); }

let scratch = null;
function scratchCanvas(w, h, i = 0) {
  scratch ||= [];
  let c = scratch[i];
  if (!c) { c = scratch[i] = document.createElement('canvas'); }
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  return c;
}
export { scratchCanvas };

/**
 * @param ctx سياق الرسم
 * @param project المشروع
 * @param t الزمن بالثواني
 * @param opts { cache, outW, outH, transparent, viewMatrix, quality }
 */
export function renderFrame(ctx, project, t, opts = {}) {
  const outW = opts.outW ?? ctx.canvas.width;
  const outH = opts.outH ?? ctx.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, outW, outH);
  // مصفوفة العرض: من إحداثيات المشروع إلى بكسلات المخرج
  const view = opts.viewMatrix || mScale(outW / project.width, outH / project.height);
  if (!opts.transparent && project.background) {
    ctx.setTransform(...view);
    ctx.fillStyle = project.background;
    ctx.fillRect(0, 0, project.width, project.height);
  }
  if (project.frameList) syncFrames(project);
  const camera = sceneHooks.camera ? sceneHooks.camera(project, t) : null;
  const cache = new Map();
  let sched = null;
  const pxScale = Math.hypot(view[0], view[1]);
  for (const layer of project.layers) {
    if (!isLayerActive(layer, t, project.duration)) continue;
    if (layer.hidden || layer.isCamera) continue;
    const asset = getAsset(project, layer.assetId);
    let s = evalLayer(layer, t);
    // صفحة العزل: الطبقات الأخرى تظهر شبه شفافة
    if (opts.isolate && opts.isolate.id !== layer.id) s = { ...s, opacity: s.opacity * opts.isolate.alpha };
    let m = worldMatrix(project, layer, t, cache);
    // حركات الوضع 1 (PowerPoint): تُطبَّق وقت الرسم فقط
    if (project.anims?.length) {
      sched ||= schedule(project);
      const an = animState(project, layer, t, m, asset?.width || 100, asset?.height || 100, sched);
      if (an) {
        m = an.m;
        let a = an.alpha;
        // في المحرر (دون تشغيل) يظهر العنصر المخفي بحركته طيفًا خفيفًا لتجده وتحرّكه
        const ghost = opts.preview && !opts.playing && (an.hiddenByAnim || a < 0.18 || (an.clip && an.clip.p <= 0.001));
        if (ghost) a = Math.max(a, 0.18);
        s = { ...s, opacity: s.opacity * a, brightness: s.brightness * an.bright, clip: ghost && an.clip?.p <= 0.001 ? null : an.clip, fx: an.fx.length ? an.fx : null };
        if (an.tintAmt > s.tintAmount) { s.tint = an.tint; s.tintAmount = an.tintAmt; }
        // ثلاثي الأبعاد والتفكك والتحوّل من الحركات الجاهزة
        const P = an.p3;
        if (P && Object.keys(P).length) {
          for (const k of ['rotX', 'rotY', 'spin', 'ripple', 'twirl', 'bulge']) if (P[k]) s[k] = (s[k] || 0) + P[k];
          for (const k of ['wrap', 'dissolve', 'morph']) if (P[k] != null) s[k] = k === 'dissolve' && P._lay?.breakStyle ? P[k] : Math.max(s[k] || 0, P[k]);
          if (P._lay) s._lay = P._lay;
        }
      }
    }
    if (s.opacity <= 0.001) continue;
    let base = view;
    if (camera) base = multiply(view, camera.matrixFor(layer));
    m = multiply(base, m);
    drawLayer(ctx, project, layer, asset, s, m, t, { ...opts, pxScale: pxScale * (camera?.zoom || 1) });
  }
  for (const fn of sceneHooks.post) fn(ctx, project, t, { view, outW, outH, ...opts });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
}

export function drawLayer(ctx, project, layer, asset, s, m, t, opts) {
  const custom = asset && layerRenderers.get(asset.type);
  const src = asset ? opts.cache?.get(asset.id) : null;
  const w = asset?.width || 100, h = asset?.height || 100;
  const filters = [];
  const k = Math.hypot(m[0], m[1]) || 1;
  if (s.blur > 0) filters.push(`blur(${(s.blur * k).toFixed(2)}px)`);
  if (s.brightness !== 1) filters.push(`brightness(${s.brightness})`);
  if (s.fx) filters.push(...s.fx);
  if (hasAdjust(s)) filters.unshift(...adjustFilterCss(s));
  const fxOn = hasEffects(s);
  const tinted = s.tintAmount > 0.001 || fxOn;

  const paint = (c, mm) => {
    c.setTransform(...mm);
    if (s.clip) { c.save(); applyClip(c, s.clip, w, h); try { paint0(c, mm); } finally { c.restore(); } return; }
    paint0(c, mm);
  };
  const paint0 = (c, mm) => {
    // لقطة 2.5D: يمر العنصر بمحرك WebGL ثم يُرسم مشوّهًا (المحتوى نفسه يُرسم بالطريقة العادية)
    const L = s._lay ? { ...layer, ...s._lay } : layer;
    // الشبكة الحرة: المحتوى نفسه يُرسم منثنيًا، فيعمل مع النص والصورة وكل المؤثرات بعده
    const warped = !opts._raw && meshWarpOf(layer, t, asset);
    const content = (rc, ly = layer, as = asset, ss = s, wp = warped) => (wp ? drawWarped(rc, wp, ly.id, () => (r2) => drawLayerContent(r2, project, ly, as, ss, t, opts)) : drawLayerContent(rc, project, ly, as, ss, t, opts));
    // تحوّل الشكل: الحروف تنساب بحوافها إلى العنصر الهدف (الافتراضي)، والجزيئات اختيار ثانٍ
    if (!opts._raw && L.morphTo && (s.morph || 0) > 0.001 && (L.morphStyle || 'shape') === 'shape') {
      const tl = project.layers.find((x) => x.id === L.morphTo);
      const ta = tl && getAsset(project, tl.assetId);
      if (tl && ta) {
        const ts = evalLayer(tl, t), tw = meshWarpOf(tl, t, ta);
        const key = assetKey(asset, t) + '#' + assetKey(ta, t) + '#' + (warped ? warped.key : '') + '#' + (tw ? tw.key : '');
        if (drawShapeMorph(c, { layer, w, h, p: Math.min(1, s.morph), m: mm, quality: opts.preview ? 1 : 2, key,
          raster: (rc) => content(rc),
          target: { w: ta.width || 100, h: ta.height || 100, raster: (rc) => content(rc, tl, ta, ts, tw) } })) return;
      }
    }
    if (!opts._raw && needsDeform(s, L)) {
      const raster = (rc) => content(rc);
      let target = null;
      if (L.morphTo && (s.morph || 0) > 0.001) {
        const tl = project.layers.find((x) => x.id === L.morphTo);
        const ta = tl && getAsset(project, tl.assetId);
        if (tl && ta) { const ts = evalLayer(tl, t); target = { w: ta.width || 100, h: ta.height || 100, raster: (rc) => drawLayerContent(rc, project, tl, ta, ts, t, opts) }; }
      }
      if (drawDeformed(c, { s, layer: L, w, h, t, m: mm, raster, target })) return;
    }
    if (warped) { content(c); return; }
    let drawn = false;
    for (const dec of layerDecorators) {
      if (dec(c, { project, layer, asset, src, s, m: mm, t, opts, w, h })) { drawn = true; break; }
    }
    if (drawn) return;
    if (custom) custom(c, { project, layer, asset, src, s, m: mm, t, opts, w, h });
    else if (src) c.drawImage(opts.preview || opts.lowRes ? previewSource(src, Math.hypot(mm[0], mm[1]), w) : src, 0, 0, w, h);
    else {
      // عنصر لم يُحمّل بعد: مستطيل مؤقت
      c.fillStyle = 'rgba(128,128,128,.35)';
      c.fillRect(0, 0, w, h);
    }
  };

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, s.opacity)) * (opts.alphaMul ?? 1);
  if (layer.blend && layer.blend !== 'normal') ctx.globalCompositeOperation = layer.blend;
  if (!tinted) {
    ctx.filter = filters.length ? filters.join(' ') : 'none';
    paint(ctx, m);
  } else {
    // التلوين: نرسم الطبقة في لوح جانبي ونصبغها ثم نركّبها
    const cw = ctx.canvas.width, ch = ctx.canvas.height;
    const off = scratchCanvas(cw, ch, 1);
    const o = off.getContext('2d');
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalAlpha = 1; o.filter = 'none'; o.globalCompositeOperation = 'source-over';
    o.clearRect(0, 0, cw, ch);
    paint(o, m);
    o.setTransform(1, 0, 0, 1, 0, 0);
    if (s.tintAmount > 0.001) {
      o.globalCompositeOperation = 'source-atop';
      o.globalAlpha = s.tintAmount;
      o.fillStyle = s.tint;
      o.fillRect(0, 0, cw, ch);
      o.globalCompositeOperation = 'source-over';
      o.globalAlpha = 1;
    }
    // مؤثرات الطبقة (المرحلة 4)
    if (fxOn) filters.push(...applyLayerEffects(off, s, opts.pxScale || 1, m, w, h, layer));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = filters.length ? filters.join(' ') : 'none';
    ctx.drawImage(off, 0, 0);
  }
  ctx.restore();
}

/** الشبكة الحرة للطبقة عند الزمن t إن كانت منثنية، وإلا null */
function meshWarpOf(layer, t, a) {
  const M = layer.mesh;
  if (!M || M.on === false) return null;
  const off = meshOffsets(layer, layerTime(layer, t));
  if (!meshMoved(off)) return null;
  return { M, off, w: a?.width || 100, h: a?.height || 100, key: off.map((o) => o[0].toFixed(1) + ',' + o[1].toFixed(1)).join(';') };
}

/** مفتاح محتوى العنصر (لإعادة حساب التحوّل حين يتغير النص أو اللون) */
function assetKey(a, t) {
  if (!a) return '';
  return [a.id, a.type, a.text, a.font, a.size, a.color, a.weight, a.outline, a.outlineWidth, a.width, a.height, a.type === 'video' ? Math.floor(t * 12) : ''].join('|');
}

/** يرسم المحتوى منثنيًا بالشبكة: يُرسم أولًا في لوح جانبي بدقة الشاشة، ثم مثلثًا مثلثًا */
const warpCanvases = new Map();
function drawWarped(c, wp, id, mk) {
  const raw = mk();
  const T = c.getTransform();
  const k = Math.min(Math.max(0.25, Math.hypot(T.a, T.b)), 2400 / Math.max(wp.w || 1, wp.h || 1));
  const w = wp.w, h = wp.h;
  let cv = warpCanvases.get(id);
  if (!cv) { cv = document.createElement('canvas'); warpCanvases.set(id, cv); }
  const W = Math.max(2, Math.round(w * k)), H = Math.max(2, Math.round(h * k));
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
  g.setTransform(k, 0, 0, k, 0, 0);
  raw(g);
  drawMesh(c, cv, buildWarp(w, h, wp.M, wp.off), w, h);
}

/** يرسم محتوى الطبقة وحده في إحداثياتها (0..w، 0..h) دون تحويل أو شفافية — يستعمله محرك 2.5D */
function drawLayerContent(c, project, layer, asset, s, t, opts) {
  const custom = asset && layerRenderers.get(asset.type);
  const src = asset ? opts.cache?.get(asset.id) : null;
  const w = asset?.width || 100, h = asset?.height || 100;
  const m = c.getTransform();
  const mm = [m.a, m.b, m.c, m.d, m.e, m.f];
  const o2 = { ...opts, _raw: true };
  for (const dec of layerDecorators) if (dec(c, { project, layer, asset, src, s, m: mm, t, opts: o2, w, h })) return;
  if (custom) custom(c, { project, layer, asset, src, s, m: mm, t, opts: o2, w, h });
  else if (src) c.drawImage(src, 0, 0, w, h);
}

export function cameraAt(project, t) { return sceneHooks.camera ? sceneHooks.camera(project, t) : null; }

/** مصفوفة الطبقة كما تظهر في المشهد (مع الكاميرا والعمق) */
export function fullMatrix(project, layer, t) {
  const w = worldMatrix(project, layer, t);
  const cam = cameraAt(project, t);
  return cam ? multiply(cam.matrixFor(layer), w) : w;
}

/** صندوق الطبقة في إحداثيات المشروع (أربع زوايا) */
export function layerCorners(project, layer, t) {
  const asset = getAsset(project, layer.assetId);
  const w = asset?.width || 100, h = asset?.height || 100;
  const m = fullMatrix(project, layer, t);
  return [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
}

// معاينة الصور الكبيرة: نسخ مصغرة (½، ¼، ⅛…) تُرسم على الشاشة بدل الأصل؛ التصدير يبقى بالدقة الكاملة
const mips = new WeakMap();
function previewSource(src, scale, w) {
  const sw = src.naturalWidth || src.videoWidth || src.width || 0;
  if (!sw || sw <= 1024 || src instanceof HTMLVideoElement || typeof document === 'undefined') return src;
  const need = Math.max(1, w * scale * 1.25); // البكسلات المطلوبة على الشاشة
  let lv = 0;
  while (sw / 2 ** (lv + 1) >= need && lv < 5) lv++;
  if (!lv) return src;
  let m = mips.get(src);
  if (!m) mips.set(src, (m = []));
  if (!m[lv]) {
    const prev = lv > 1 && m[lv - 1] ? m[lv - 1] : src;
    const sh = src.naturalHeight || src.height;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw / 2 ** lv)); c.height = Math.max(1, Math.round(sh / 2 ** lv));
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(prev, 0, 0, c.width, c.height);
    m[lv] = c;
  }
  return m[lv];
}
