// الوضع 1: حركات جاهزة كما في PowerPoint (دخول، وتأكيد، وخروج، ومسارات حركة)
// الحركات تُحفظ في project.anims بترتيب «جزء الحركات»، ولا تغيّر خصائص الطبقة نفسها:
// تُطبَّق وقت الرسم فقط، فيبقى تحرير الطبقة على المشهد بحالتها النهائية كما في PowerPoint.
import { multiply, translate, rotate, scale, apply, clamp, uid } from './math.js';

export const KINDS = {
  entrance: { label: 'دخول', color: '#5fd38d' },
  emphasis: { label: 'تأكيد', color: '#f2c94c' },
  exit: { label: 'خروج', color: '#ff5d73' },
  path: { label: 'مسار حركة', color: '#7fb2ff' },
  d3: { label: 'ثلاثي', color: '#b08cff' },
  shatter: { label: 'تفكك', color: '#ff9f43' }
};

const DIRS4 = [['bottom', 'من الأسفل'], ['top', 'من الأعلى'], ['left', 'من اليسار'], ['right', 'من اليمين']];
const DIRS2 = [['v', 'رأسي'], ['h', 'أفقي']];
const PATH_DIRS = [['down', 'لأسفل'], ['up', 'لأعلى'], ['left', 'لليسار'], ['right', 'لليمين']];

// الحركات وأسماؤها كما في المواصفات
export const EFFECTS = {
  entrance: [
    { id: 'appear', label: 'ظهور' },
    { id: 'fade', label: 'تلاشٍ' },
    { id: 'fly', label: 'طيران للداخل', dirs: DIRS4 },
    { id: 'float', label: 'طفو للداخل', dirs: [['bottom', 'لأعلى'], ['top', 'لأسفل']] },
    { id: 'split', label: 'انقسام', dirs: DIRS2 },
    { id: 'wipe', label: 'مسح', dirs: DIRS4 },
    { id: 'shape', label: 'شكل' },
    { id: 'wheel', label: 'عجلة' },
    { id: 'bars', label: 'أشرطة عشوائية', dirs: [['h', 'أفقية'], ['v', 'رأسية']] },
    { id: 'growturn', label: 'نمو ودوران' },
    { id: 'zoom', label: 'تكبير' },
    { id: 'swivel', label: 'دوران محوري' },
    { id: 'bounce', label: 'ارتداد' },
    { id: 'corner', label: 'من الزاوية', dirs: [['tl', 'أعلى يمين'], ['tr', 'أعلى يسار'], ['bl', 'أسفل يمين'], ['br', 'أسفل يسار']] }
  ],
  emphasis: [
    { id: 'pulse', label: 'نبض' },
    { id: 'colorpulse', label: 'نبض لوني', color: true },
    { id: 'teeter', label: 'تأرجح' },
    { id: 'spin', label: 'دوران' },
    { id: 'growshrink', label: 'تكبير/تصغير' },
    { id: 'desaturate', label: 'إزالة التشبع' },
    { id: 'darken', label: 'تغميق' },
    { id: 'lighten', label: 'تفتيح' },
    { id: 'transparency', label: 'شفافية' },
    { id: 'objcolor', label: 'تغيير لون العنصر', color: true },
    { id: 'complement', label: 'اللون المتمم' },
    { id: 'linecolor', label: 'تغيير لون الحد', color: true },
    { id: 'fillcolor', label: 'تغيير لون التعبئة', color: true },
    { id: 'flash', label: 'وميض عريض' },
    { id: 'wave', label: 'موجة' },
    { id: 'squash', label: 'هرس' },
    { id: 'ripple__Waves', label: 'تموج' },
    { id: 'twirl', label: 'دوامة' },
    { id: 'bulge', label: 'انتفاخ' }
  ],
  // ثلاثي الأبعاد (WebGL): لف على أسطوانة أو كرة أو بيضة مع دوران 360°، وقلب حول X وY
  d3: [
    { id: 'cyl', label: 'أسطوانة' },
    { id: 'sphere', label: 'كرة' },
    { id: 'egg', label: 'بيضة' },
    { id: 'flipX__FlipHorizontal2', label: 'قلب' },
    { id: 'flipY', label: 'دوران' },
    { id: 'swing', label: 'باب' },
    { id: 'tilt', label: 'إمالة' }
  ],
  // التفكك والتجميع والتحوّل
  shatter: [
    { id: 'glass', label: 'زجاج' },
    { id: 'dust', label: 'غبار' },
    { id: 'fireworks', label: 'ألعاب' },
    { id: 'assemble', label: 'تجميع' },
    { id: 'morph', label: 'تحوّل', target: true }
  ],
  path: [
    { id: 'line', label: 'خط', dirs: PATH_DIRS },
    { id: 'arc', label: 'قوس', dirs: PATH_DIRS },
    { id: 'turn', label: 'منعطف', dirs: PATH_DIRS },
    { id: 'pshape', label: 'شكل' },
    { id: 'loop', label: 'حلقة' },
    { id: 'custom', label: 'مسار حر' }
  ]
};
// الخروج يعكس الدخول
EFFECTS.exit = EFFECTS.entrance.filter((e) => e.id !== 'corner').concat([{ id: 'corner', label: 'إلى الزاوية', dirs: EFFECTS.entrance.at(-1).dirs }]).map((e) => ({ ...e, label: e.label.replace('للداخل', 'للخارج').replace('ظهور', 'اختفاء').replace('نمو ودوران', 'تقلص ودوران').replace('تكبير', 'تصغير') }));

export function effectDef(kind, id) { return EFFECTS[kind]?.find((e) => e.id === id); }
export function effectLabel(a) { return effectDef(a.kind, a.effect)?.label || a.effect; }

// الحركات التي تبقى نتيجتها بعد انتهائها (كما في PowerPoint)
const PERSIST = new Set(['glass', 'dust', 'fireworks', 'morph', 'spin', 'growshrink', 'desaturate', 'darken', 'lighten', 'transparency', 'objcolor', 'complement', 'linecolor', 'fillcolor']);

export function createAnim(layerId, kind, effect, opts = {}) {
  const def = effectDef(kind, effect);
  return {
    id: uid('anm'), layerId, kind, effect,
    start: opts.start || 'after', // with | after
    dur: opts.dur ?? (effect === 'appear' ? 0.01 : kind === 'path' ? 2 : 0.6),
    delay: opts.delay ?? 0,
    dir: opts.dir ?? def?.dirs?.[0]?.[0] ?? null,
    repeat: opts.repeat ?? 1, // عدد المرات، أو 'end' حتى نهاية المشهد
    color: opts.color ?? (def?.color ? '#e63946' : null),
    amount: opts.amount ?? 1.5,
    points: opts.points || null,
    target: opts.target || null // طبقة الهدف للتحوّل
  };
}

/** يحسب زمن بداية ونهاية كل حركة بحسب «مع السابقة» و«بعد السابقة» والتأخير */
export function schedule(project) {
  const list = project.anims || [];
  let prevT0 = 0, prevEnd = 0;
  const out = new Map();
  list.forEach((a, i) => {
    const base = i === 0 ? 0 : a.start === 'with' ? prevT0 : prevEnd;
    const t0 = base + (+a.delay || 0);
    const reps = a.repeat === 'end' ? Infinity : Math.max(1, +a.repeat || 1);
    const dur = Math.max(0.01, +a.dur || 0.01);
    const end = reps === Infinity ? Math.max(t0 + dur, project.duration) : t0 + dur * reps;
    out.set(a.id, { t0, end, dur, reps });
    prevT0 = t0;
    prevEnd = Math.max(prevEnd, reps === Infinity ? t0 + dur : end);
  });
  return out;
}

/** نهاية آخر حركة (لضبط مدة المشهد عند التسجيل) */
export function animsEnd(project) {
  let e = 0;
  for (const [, v] of schedule(project)) e = Math.max(e, isFinite(v.end) ? v.end : 0);
  return e;
}

const easeOut = (p) => 1 - (1 - p) ** 3;
const easeInOut = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
function bounceOut(p) {
  const n = 7.5625, d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
}
// عشوائية ثابتة للأشرطة
const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** إزاحة مسار الحركة عند التقدم e (0..1) */
export function pathOffset(a, e, W = 1080, H = 1080) {
  const L = Math.min(W, H) * 0.35;
  const dv = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[a.dir || 'down'] || [0, 1];
  const perp = [-dv[1], dv[0]];
  switch (a.effect) {
    case 'line': return [dv[0] * L * e, dv[1] * L * e];
    case 'arc': { const h = Math.sin(Math.PI * e) * L * 0.4; return [dv[0] * L * e + perp[0] * h, dv[1] * L * e + perp[1] * h]; }
    case 'turn': {
      const q = e < 0.5 ? e * 2 : 1, r = e < 0.5 ? 0 : (e - 0.5) * 2;
      return [dv[0] * L * 0.6 * q + perp[0] * L * 0.6 * r, dv[1] * L * 0.6 * q + perp[1] * L * 0.6 * r];
    }
    case 'pshape': { const r = L * 0.45, ang = 2 * Math.PI * e - Math.PI / 2; return [r * Math.cos(ang), r * Math.sin(ang) + r]; }
    case 'loop': { const r = L * 0.25, ang = 2 * Math.PI * e; return [L * e + r * Math.sin(ang), -r * (1 - Math.cos(ang))]; }
    case 'custom': {
      const pts = a.points;
      if (!pts?.length) return [0, 0];
      // طول المسار التراكمي لسرعة ثابتة على طوله
      let total = 0; const seg = [];
      for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(d); total += d; }
      let target = total * e;
      for (let i = 1; i < pts.length; i++) {
        if (target <= seg[i - 1] || i === pts.length - 1) {
          const k = seg[i - 1] ? clamp(target / seg[i - 1], 0, 1) : 1;
          return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k - pts[0][0], pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k - pts[0][1]];
        }
        target -= seg[i - 1];
      }
      return [0, 0];
    }
  }
  return [0, 0];
}

/** حالة الدخول عند التقدم p (1 = ظاهر تمامًا). الخروج يستعملها معكوسة */
function entranceState(a, p, st, W, H, cx, cy) {
  const e = easeOut(p);
  switch (a.effect) {
    case 'appear': if (p <= 0) st.alpha = 0; break;
    case 'fade': st.alpha *= e; break;
    case 'fly': {
      const d = { bottom: [0, 1], top: [0, -1], left: [-1, 0], right: [1, 0] }[a.dir || 'bottom'];
      const far = d[0] ? (d[0] > 0 ? W - cx : cx) + st.r : (d[1] > 0 ? H - cy : cy) + st.r;
      st.dx += d[0] * far * (1 - e); st.dy += d[1] * far * (1 - e);
      break;
    }
    case 'float': st.alpha *= e; st.dy += (a.dir === 'top' ? -1 : 1) * 80 * (1 - e); break;
    case 'split': st.clip = { kind: 'split', p: e, dir: a.dir || 'v' }; break;
    case 'wipe': st.clip = { kind: 'wipe', p: e, dir: a.dir || 'bottom' }; break;
    case 'shape': st.clip = { kind: 'circle', p: e }; break;
    case 'wheel': st.clip = { kind: 'wheel', p: e }; break;
    case 'bars': st.clip = { kind: 'bars', p, dir: a.dir || 'h' }; break;
    case 'growturn': st.s *= e; st.rot += -90 * (1 - e); st.alpha *= Math.min(1, p * 2); break;
    case 'zoom': st.s *= e; st.alpha *= Math.min(1, p * 1.5); break;
    case 'swivel': st.sx *= Math.abs(Math.cos((1 - e) * Math.PI * 2.5)) * (0.15 + 0.85 * e) + 0.0001; st.alpha *= Math.min(1, p * 3); break;
    case 'bounce': st.dy -= (1 - bounceOut(p)) * Math.min(H * 0.6, cy + st.r); st.alpha *= Math.min(1, p * 4); break;
    case 'corner': {
      const d = a.dir || 'tl';
      const tx = d.includes('l') ? -st.r : W + st.r, ty = d.includes('t') ? -st.r : H + st.r;
      st.dx += (tx - cx) * (1 - e); st.dy += (ty - cy) * (1 - e);
      st.s *= 0.25 + 0.75 * e; st.rot += -180 * (1 - e);
      break;
    }
  }
}

function emphasisState(a, p, st) {
  const e = easeInOut(p), bump = Math.sin(Math.PI * p);
  switch (a.effect) {
    case 'pulse': st.s *= 1 + 0.12 * bump; break;
    case 'colorpulse': st.tint = a.color || '#e63946'; st.tintAmt = Math.max(st.tintAmt, 0.7 * bump); break;
    case 'teeter': st.rot += 10 * Math.sin(4 * Math.PI * p) * (1 - p * 0.6); break;
    case 'spin': st.rot += 360 * e; break;
    case 'growshrink': st.s *= 1 + ((+a.amount || 1.5) - 1) * e; break;
    case 'desaturate': st.fx.push(`grayscale(${e.toFixed(3)})`); break;
    case 'darken': st.bright *= 1 - 0.55 * e; break;
    case 'lighten': st.bright *= 1 + 0.6 * e; break;
    case 'transparency': st.alpha *= 1 - 0.5 * e; break;
    case 'objcolor': st.tint = a.color || '#e63946'; st.tintAmt = Math.max(st.tintAmt, 0.75 * e); break;
    case 'complement': st.fx.push(`hue-rotate(${(180 * e).toFixed(1)}deg)`); break;
    case 'linecolor': if (e > 0.01) st.fx.push(`drop-shadow(0 0 ${(3 * e).toFixed(2)}px ${a.color || '#e63946'})`, `drop-shadow(0 0 ${(1.5 * e).toFixed(2)}px ${a.color || '#e63946'})`); break;
    case 'fillcolor': st.tint = a.color || '#e63946'; st.tintAmt = Math.max(st.tintAmt, e); break;
    case 'flash': st.bright *= 1 + 1.4 * bump; st.s *= 1 + 0.06 * bump; break;
    case 'wave': st.dy -= 24 * Math.sin(2 * Math.PI * p) * bump; st.skew += 10 * Math.sin(2 * Math.PI * p); break;
    case 'squash': { const q = 0.3 * Math.sin(2 * Math.PI * p) * (1 - p * 0.5); st.sx *= 1 + q; st.sy *= 1 - q; break; }
    case 'ripple': st.p3.ripple = (st.p3.ripple || 0) + 0.6 * bump; break;
    case 'twirl': st.p3.twirl = (st.p3.twirl || 0) + 200 * bump; break;
    case 'bulge': st.p3.bulge = (st.p3.bulge || 0) + 0.6 * bump; break;
  }
}

/** ثلاثي الأبعاد: قيم تُضاف إلى خصائص الطبقة لمحرك WebGL */
function d3State(a, p, st) {
  const e = easeInOut(p), P = st.p3;
  switch (a.effect) {
    case 'cyl': case 'sphere': case 'egg':
      P.wrap = 1; P.spin = (P.spin || 0) + 360 * e;
      P._lay = { ...(P._lay || {}), wrapShape: a.effect === 'cyl' ? 'cylinder' : a.effect };
      break;
    case 'flipX': P.rotX = (P.rotX || 0) + 360 * e; break;
    case 'flipY': P.rotY = (P.rotY || 0) + 360 * e; break;
    case 'swing': P.rotY = (P.rotY || 0) + 50 * Math.sin(2 * Math.PI * p) * (1 - p * 0.6); break;
    case 'tilt': P.rotX = (P.rotX || 0) + 35 * Math.sin(2 * Math.PI * p) * (1 - p * 0.5); break;
  }
}

/** التفكك والتجميع والتحوّل */
function shatterState(a, p, st) {
  const e = easeInOut(p), P = st.p3;
  if (a.effect === 'morph') {
    if (!a.target) return;
    P.morph = Math.max(P.morph || 0, e);
    P._lay = { ...(P._lay || {}), morphTo: a.target };
    return;
  }
  const style = a.effect === 'assemble' ? 'glass' : a.effect;
  P.dissolve = a.effect === 'assemble' ? 1 - e : Math.max(P.dissolve || 0, e);
  P._lay = { ...(P._lay || {}), breakStyle: a.dir && a.effect === 'assemble' ? a.dir : style };
}

/**
 * يطبّق حركات الطبقة عند الزمن t.
 * يعيد null إن لم تكن للطبقة حركات، وإلا {alpha, m, clip, fx, bright, tint, tintAmt, hiddenByAnim}
 * m: مصفوفة الطبقة بعد الحركة، cx/cy مركز الطبقة في المشهد، r نصف قطرها
 */
export function animState(project, layer, t, m, w, h, sched = schedule(project)) {
  const list = (project.anims || []).filter((a) => a.layerId === layer.id);
  if (!list.length) return null;
  const [cx, cy] = apply(m, w / 2, h / 2);
  const r = Math.hypot(m[0] * w, m[1] * w, m[2] * h, m[3] * h) / 2;
  const st = { p3: {}, alpha: 1, dx: 0, dy: 0, s: 1, sx: 1, sy: 1, rot: 0, skew: 0, clip: null, fx: [], bright: 1, tint: null, tintAmt: 0, r, hiddenByAnim: false };
  const W = project.width, H = project.height;
  // قبل أول دخول: مخفي. بعد آخر خروج: مخفي
  const ent = list.filter((a) => a.kind === 'entrance').map((a) => sched.get(a.id)).filter(Boolean);
  const ex = list.filter((a) => a.kind === 'exit').map((a) => sched.get(a.id)).filter(Boolean);
  if (ent.length && t < Math.min(...ent.map((s) => s.t0))) { st.alpha = 0; st.hiddenByAnim = true; }
  if (ex.length && t >= Math.max(...ex.map((s) => s.end))) { st.alpha = 0; st.hiddenByAnim = true; }
  // التجميع: قبل بدايته يكون العنصر مبعثرًا
  for (const a of list) if (a.kind === 'shatter' && a.effect === 'assemble') { const sc = sched.get(a.id); if (sc && t < sc.t0) shatterState(a, 0, st); }
  for (const a of list) {
    const sc = sched.get(a.id);
    if (!sc || t < sc.t0) continue;
    const done = t >= sc.end;
    let p;
    if (done) p = 1;
    else { const lt = (t - sc.t0) / sc.dur; p = lt - Math.floor(lt); if (lt > 0 && p === 0) p = 1; }
    if (a.kind === 'entrance') { if (!done) entranceState(a, p, st, W, H, cx, cy); }
    else if (a.kind === 'exit') { if (!done) entranceState(a, 1 - p, st, W, H, cx, cy); }
    else if (a.kind === 'emphasis') { if (!done || PERSIST.has(a.effect)) emphasisState(a, done ? 1 : p, st); }
    else if (a.kind === 'd3') { if (!done) d3State(a, p, st); }
    else if (a.kind === 'shatter') { if (!done || PERSIST.has(a.effect)) shatterState(a, done ? 1 : p, st); }
    else if (a.kind === 'path') {
      // المسار يتراكم: تبقى الطبقة في نهاية كل مسار سابق
      const reps = sc.reps === Infinity ? 1 : sc.reps;
      const e = done ? 1 : easeInOut(p);
      const [ox, oy] = pathOffset(a, e, W, H);
      const [fx, fy] = pathOffset(a, 1, W, H);
      const k = done ? reps : Math.floor((t - sc.t0) / sc.dur);
      st.dx += a.effect === 'pshape' ? ox : ox + fx * (done ? reps - 1 : k);
      st.dy += a.effect === 'pshape' ? oy : oy + fy * (done ? reps - 1 : k);
    }
  }
  // التحويل حول مركز الطبقة في المشهد
  let mm = m;
  if (st.dx || st.dy || st.s !== 1 || st.sx !== 1 || st.sy !== 1 || st.rot || st.skew) {
    let pre = translate(cx + st.dx, cy + st.dy);
    if (st.rot) pre = multiply(pre, rotate(st.rot));
    if (st.skew) pre = multiply(pre, [1, 0, Math.tan(st.skew * Math.PI / 180), 1, 0, 0]);
    pre = multiply(pre, scale(st.s * st.sx, st.s * st.sy));
    pre = multiply(pre, translate(-cx, -cy));
    mm = multiply(pre, m);
  }
  st.m = mm;
  return st;
}

/**
 * سلسلة على عنصر واحد بلمسة: دخول من الزاوية ← ثبات (نبض) ← تحوّل إلى عنصر آخر (إن وُجد) ← تفكك ← خروج.
 * تعيد قائمة حركات تُضاف إلى project.anims.
 */
export function buildChain(layerId, { target = null, entrance = 'corner', burst = 'fireworks' } = {}) {
  const out = [
    createAnim(layerId, 'entrance', entrance, { start: 'after', dur: 0.9 }),
    createAnim(layerId, 'emphasis', 'pulse', { start: 'after', dur: 0.6 })
  ];
  if (target) out.push(createAnim(layerId, 'shatter', 'morph', { start: 'after', dur: 1.4, target }));
  out.push(createAnim(layerId, 'shatter', burst, { start: 'after', dur: 1.2 }));
  return out;
}

/** يقص الطبقة في إحداثياتها المحلية (0..w، 0..h) لحركات المسح والانقسام والشكل والعجلة والأشرطة */
export function applyClip(c, clip, w, h) {
  const p = clamp(clip.p, 0, 1);
  c.beginPath();
  switch (clip.kind) {
    case 'wipe': {
      const d = clip.dir;
      if (d === 'bottom') c.rect(0, h * (1 - p), w, h * p);
      else if (d === 'top') c.rect(0, 0, w, h * p);
      else if (d === 'left') c.rect(0, 0, w * p, h);
      else c.rect(w * (1 - p), 0, w * p, h);
      break;
    }
    case 'split':
      if (clip.dir === 'h') c.rect(0, h / 2 * (1 - p), w, h * p);
      else c.rect(w / 2 * (1 - p), 0, w * p, h);
      break;
    case 'circle': c.ellipse(w / 2, h / 2, Math.max(0.01, w * 0.71 * p), Math.max(0.01, h * 0.71 * p), 0, 0, Math.PI * 2); break;
    case 'wheel': {
      const R = Math.hypot(w, h);
      c.moveTo(w / 2, h / 2);
      c.arc(w / 2, h / 2, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
      c.closePath();
      break;
    }
    case 'bars': {
      const n = 24;
      for (let i = 0; i < n; i++) {
        const on = rnd(i) < p * 1.02 || p >= 1;
        if (!on) continue;
        if (clip.dir === 'v') c.rect(w * i / n, 0, w / n + 0.5, h);
        else c.rect(0, h * i / n, w, h / n + 0.5);
      }
      if (p <= 0) c.rect(0, 0, 0, 0);
      break;
    }
  }
  c.clip();
}
