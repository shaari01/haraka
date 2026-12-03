// الوضع 2: إطارات وطبقات كما في Photoshop.
// الطبقة واحدة لا تُنسخ أبدًا؛ لكل إطار تُحفظ حالتها فقط (الظهور والموضع والشفافية والمؤثرات) في layer.frames[frameId].
import { evalHooks } from './project.js';
import { uid } from './math.js';

export const FRAME_KEYS = ['x', 'y', 'scale', 'scaleX', 'scaleY', 'rotation', 'opacity', 'blur', 'brightness', 'tintAmount', 'rotX', 'rotY', 'wrap', 'spin', 'ripple', 'twirl', 'bulge', 'dissolve', 'morph'];
export const FRAME_DURS = [0, 0.1, 0.2, 0.5, 1, 2];
export const LOOPS = [['once', 'مرة واحدة'], ['3', '3 مرات'], ['forever', 'بلا نهاية']];

const hasFrames = (p) => (p.frameList?.length || 0) > 0;
export { hasFrames };

/** مدة الإطار الفعلية (الإطار بمدة 0 يأخذ إطارًا واحدًا من الثانية) */
export const frameDur = (p, f) => Math.max(+f.dur || 0, 1 / (p.fps || 30));

export function frameTimes(p) {
  const starts = [];
  let t = 0;
  for (const f of p.frameList || []) { starts.push(t); t += frameDur(p, f); }
  return { starts, total: t };
}

export function frameIndexAt(p, t) {
  const { starts, total } = frameTimes(p);
  if (!starts.length) return -1;
  let tt = total > 0 ? t % total : 0;
  if (t > 0 && Math.abs(tt) < 1e-9 && t >= total * loopCount(p) - 1e-9) tt = total - 1e-9; // آخر لحظة تبقى على آخر إطار
  let i = 0;
  while (i + 1 < starts.length && starts[i + 1] <= tt + 1e-9) i++;
  return i;
}

export const loopCount = (p) => (p.frameLoop === '3' ? 3 : 1);

/** يضبط مدة المشهد على مجموع الإطارات ويربط كل طبقة بجدول الإطارات (خاصية غير محفوظة) */
export function syncFrames(p) {
  if (!hasFrames(p)) { for (const l of p.layers) if (l._fr) delete l._fr; return; }
  const { starts, total } = frameTimes(p);
  const info = { starts, total, ids: p.frameList.map((f) => f.id) };
  p.duration = Math.max(0.05, Math.round(total * loopCount(p) * 1000) / 1000);
  for (const l of p.layers) Object.defineProperty(l, '_fr', { value: info, enumerable: false, configurable: true, writable: true });
}

/** حالة الطبقة في إطار (المحفوظة صراحة فقط) */
export const stateOf = (layer, frameId) => layer.frames?.[frameId];

export function setFrameState(layer, frameId, k, v) {
  ((layer.frames ||= {})[frameId] ||= {})[k] = v;
}

evalHooks.push((layer, t, out) => {
  const fr = layer._fr;
  if (!fr || !layer.frames) return;
  let tt = fr.total > 0 ? t % fr.total : 0;
  if (t > 0 && tt < 1e-9) tt = fr.total - 1e-9;
  let i = 0;
  while (i + 1 < fr.starts.length && fr.starts[i + 1] <= tt + 1e-9) i++;
  const st = layer.frames[fr.ids[i]];
  if (!st) return;
  for (const k of FRAME_KEYS) if (st[k] != null) out[k] = st[k];
  if (st.visible === false) out.opacity = 0;
});

/** إطار جديد ينسخ حالة الإطار idx ويُدرج بعده */
export function insertFrame(p, idx, { dur } = {}) {
  const src = p.frameList[idx];
  const f = { id: uid('frm'), dur: dur ?? src?.dur ?? 0.1 };
  p.frameList.splice(idx + 1, 0, f);
  if (src) for (const l of p.layers) { const s = stateOf(l, src.id); if (s) (l.frames ||= {})[f.id] = { ...s }; }
  return f;
}

export function deleteFrame(p, idx) {
  if (p.frameList.length <= 1) return false;
  const [f] = p.frameList.splice(idx, 1);
  for (const l of p.layers) if (l.frames) delete l.frames[f.id];
  return true;
}

/** ينشر حالة الطبقات (أو طبقة واحدة) في الإطار idx إلى كل الإطارات */
export function propagate(p, idx, layerIds) {
  const src = p.frameList[idx];
  for (const l of p.layers) {
    if (layerIds && !layerIds.includes(l.id)) continue;
    const s = stateOf(l, src.id);
    for (const f of p.frameList) {
      if (f === src) continue;
      if (s) (l.frames ||= {})[f.id] = { ...s };
      else if (l.frames) delete l.frames[f.id];
    }
  }
}

/** إطارات وسيطة: يحسب الحركة بين إطارين ويُدرج count إطارًا بينهما */
export function tween(p, a, b, count, valueOf) {
  if (a > b) [a, b] = [b, a];
  if (a === b || count < 1) return [];
  const A = p.frameList[a], B = p.frameList[b];
  const made = [];
  for (let i = 1; i <= count; i++) {
    const k = i / (count + 1);
    const f = { id: uid('frm'), dur: A.dur };
    for (const l of p.layers) {
      const sa = { ...valueOf(l, A.id) }, sb = { ...valueOf(l, B.id) };
      const st = {};
      for (const key of FRAME_KEYS) if (typeof sa[key] === 'number' && typeof sb[key] === 'number' && (sa[key] !== l.props[key] || sb[key] !== l.props[key])) st[key] = sa[key] + (sb[key] - sa[key]) * k;
      const va = sa.visible !== false, vb = sb.visible !== false;
      if (va !== vb) {
        // ظهور أو اختفاء: تتدرج الشفافية
        const oa = va ? (sa.opacity ?? 1) : 0, ob = vb ? (sb.opacity ?? 1) : 0;
        st.opacity = oa + (ob - oa) * k;
      } else if (!va) st.visible = false;
      if (Object.keys(st).length) (l.frames ||= {})[f.id] = st;
    }
    made.push(f);
  }
  p.frameList.splice(b, 0, ...made);
  return made;
}
