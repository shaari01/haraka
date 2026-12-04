// الوضع 1: واجهة الحركات الجاهزة كما في PowerPoint: إضافة حركة بمعاينة ✓/✕، وجزء الحركات، ونسخ الحركة، والمعاينة، والتسجيل
import { h, btn, clear, toast, menu } from '../ui/dom.js';
import { timeStrip, objRange, animRange } from '../ui/timestrip.js';
import { icon } from '../ui/icons.js';
import { propSections, sceneSections } from '../ui/props.js';
import { laneDecorators } from '../ui/timeline.js';
import { stageTools } from '../ui/stage.js';
import { toolbarTools } from '../ui/editor.js';
import { openExportDialog } from '../ui/exportDialog.js';
import { tabTools } from '../ui/mobile.js';
import { KINDS, EFFECTS, effectDef, effectLabel, createAnim, schedule, animsEnd, animState, applyClip, buildChain } from '../core/pptanim.js';
const clipMod = { applyClip };
import { getLayer, evalLayer } from '../core/project.js';
import { uid } from '../core/math.js';

let pickKind = 'entrance';
let selectedAnim = null;
let pendingPath = null; // مسار حر قيد الرسم

/** يضيف حركة ويضبط مدة المشهد ويضع المؤشر عند بدايتها */
export function addAnim(ed, layerId, kind, effect, opts) {
  const p = ed.project;
  const a = createAnim(layerId, kind, effect, opts);
  (p.anims ||= []).push(a);
  const end = animsEnd(p);
  if (end > p.duration) p.duration = Math.ceil((end + 0.5) * 2) / 2;
  selectedAnim = a.id;
  const sc = schedule(p).get(a.id);
  ed.setTime(Math.max(0, sc.t0 - 0.05), { snap: false });
  return a;
}

function previewFrom(ed, t) {
  const editor = ed.editor;
  editor?.stop();
  ed.setTime(t);
  editor?.play();
}

export function record(ed) {
  const p = ed.project;
  ed.editor?.stop();
  const end = animsEnd(p);
  if (end > p.duration) { p.duration = Math.ceil(end * 2) / 2; ed.commit(); }
  const transparent = !p.background;
  openExportDialog(ed, { transparent, format: transparent ? 'webm' : 'mp4' });
}

function startPainter(ed, layer) {
  if (!(ed.project.anims || []).some((a) => a.layerId === layer.id)) return toast('لا حركات على هذه الطبقة لنسخها');
  ed.animPainter = layer.id;
  toast('اختر الآن الطبقة التي تنسخ إليها الحركات', 'info', 4000);
}

// ——— اختيار حركة جديدة (معاينة قبل الاعتماد) ———
// كل حركة أيقونة صغيرة متحركة بلا اسم (الاسم بكلمة عند الضغط المطوّل)، ولون إطارها يميّز مجموعتها.
function picker(ed, layer) {
  const box = h('div.ppt-picker');
  const kinds = h('div.ppt-kinds', { role: 'group', 'aria-label': 'النوع' });
  const grid = h('div.ppt-effects');
  const draw = () => {
    clear(kinds); clear(grid);
    for (const [k, d] of Object.entries(KINDS)) {
      const b = h('button.ppt-kind', { type: 'button', 'aria-pressed': pickKind === k, 'aria-label': d.label, title: d.label, dataset: { kind: k }, style: { '--kc': d.color }, onclick: () => { pickKind = k; draw(); } });
      b.append(animIcon(k, EFFECTS[k][Math.min(2, EFFECTS[k].length - 1)].id, 20));
      kinds.append(b);
    }
    for (const e of EFFECTS[pickKind]) {
      const b = h('button.ppt-fx', { type: 'button', dataset: { effect: e.id }, 'aria-label': e.label, title: e.label, style: { '--kc': KINDS[pickKind].color }, onclick: () => {
        if (e.id === 'custom') {
          pendingPath = { layerId: layer.id };
          ed.tool = 'animpath'; ed.emit('tool'); ed.editor?.stage.invalidate();
          toast('ارسم المسار', 'info', 3000);
          return;
        }
        const k = pickKind;
        const go = (target) => ed.tryChange(e.label, (E) => { const a = addAnim(E, layer.id, k, e.id, target ? { target } : undefined); if (target) { const t = E.layerById(target); if (t) t.hidden = true; } return a; }, { group: 'pptadd' });
        if (!e.target) return go();
        const others = ed.project.layers.filter((x) => x.id !== layer.id && !x.isCamera);
        if (!others.length) return toast('أضف عنصرًا ثانيًا');
        if (others.length === 1) return go(others[0].id);
        menu(b, others.slice().reverse().map((x) => ({ icon: 'morph', label: x.name, testid: 'morph-to', onClick: () => go(x.id) })));
      } });
      b.append(animIcon(pickKind, e.id, 22));
      grid.append(b);
    }
  };
  draw();
  box.append(kinds, grid);
  return box;
}

// أيقونات متحركة: مربع صغير يؤدي الحركة في حلقة
const icons = new Set();
let iconRaf = 0;
function animIcon(kind, effect, size) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const c = h('canvas.anim-ico', { width: Math.round(size * dpr), height: Math.round(size * dpr), 'aria-hidden': 'true', style: { width: size + 'px', height: size + 'px' } });
  c._a = { kind, effect, size, dpr };
  icons.add(c);
  if (!iconRaf) iconRaf = requestAnimationFrame(tickIcons);
  return c;
}
let iconLast = 0;
function tickIcons(now) {
  iconRaf = 0;
  // 20 إطارًا في الثانية تكفي للأيقونات، ولا تُرسم المخفية
  if (now - iconLast >= 50) {
    iconLast = now;
    for (const c of icons) {
      if (!c.isConnected) { icons.delete(c); continue; }
      if (c.offsetParent === null) continue;
      const pn = c.closest('.panel');
      if (pn && document.documentElement.classList.contains('ui-mobile') && !pn.classList.contains('open') && !pn.closest('.iso-sheet')) continue;
      drawIcon(c, now / 1000);
    }
  }
  if (icons.size) iconRaf = requestAnimationFrame(tickIcons);
}
function drawIcon(c, t) {
  const { kind, effect, size, dpr } = c._a;
  const g = c.getContext('2d');
  const W = size, S = W * 0.42;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, W);
  const per = 1.6, p = (t % per) / per;
  const proj = { width: W, height: W, duration: 10, anims: [{ id: 'i', layerId: 'L', kind, effect, start: 'after', dur: 1, delay: 0, dir: null, repeat: 1, color: '#e63946', amount: 1.5, target: kind === 'shatter' && effect === 'morph' ? 'T' : null }] };
  const m = [1, 0, 0, 1, (W - S) / 2, (W - S) / 2];
  const st = animState(proj, { id: 'L' }, Math.min(1, p * 1.25), m, S, S);
  if (!st) return;
  const col = getComputedStyle(c).color || '#ddd';
  g.globalAlpha = Math.max(0, Math.min(1, st.alpha));
  g.setTransform(...mul([dpr, 0, 0, dpr, 0, 0], st.m));
  const P = st.p3 || {};
  g.fillStyle = col;
  g.strokeStyle = col;
  if (P.dissolve != null && P.dissolve > 0.02) {
    // تفكك مبسّط: مربعات صغيرة تتطاير
    const d = P.dissolve;
    for (let i = 0; i < 16; i++) { const x = (i % 4) * S / 4, y = Math.floor(i / 4) * S / 4; const r = Math.sin(i * 12.9898) * 43758.5453 % 1; g.globalAlpha = Math.max(0, 1 - d); g.fillRect(x + (x - S / 2) * d * (1 + Math.abs(r)), y + (y - S / 2) * d * (1 + Math.abs(r)) + d * d * S * 0.5, S / 4 - 0.5, S / 4 - 0.5); }
    return;
  }
  if (P.morph) { const k = P.morph; g.beginPath(); g.roundRect?.(0, 0, S, S, S / 2 * k) ?? g.rect(0, 0, S, S); g.fill(); return; }
  let sx = 1, sy = 1;
  if (P.wrap) sx = Math.abs(Math.cos((P.spin || 0) * Math.PI / 180)) * 0.7 + 0.3;
  if (P.rotY) sx *= Math.abs(Math.cos(P.rotY * Math.PI / 180));
  if (P.rotX) sy *= Math.abs(Math.cos(P.rotX * Math.PI / 180));
  if (P.bulge) { sx *= 1 + P.bulge * 0.3; sy *= 1 + P.bulge * 0.3; }
  g.translate(S / 2, S / 2); g.scale(sx, sy);
  if (P.twirl) g.rotate(P.twirl * Math.PI / 360);
  g.translate(-S / 2, -S / 2);
  if (st.clip) { const { applyClip } = clipMod; applyClip(g, st.clip, S, S); }
  if (P.wrap && effect !== 'cyl') { g.beginPath(); g.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); g.fill(); }
  else if (P.ripple) { g.beginPath(); for (let x = 0; x <= S; x += 1) g.lineTo(x, S * 0.2 + Math.sin(x / S * 12 + t * 8) * P.ripple * 3); g.lineTo(S, S); g.lineTo(0, S); g.fill(); }
  else g.fillRect(0, 0, S, S);
}
const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];

// ——— جزء الحركات ———
function pane(ed, onlyLayerId) {
  const p = ed.project;
  const list = p.anims || [];
  const sched = schedule(p);
  const box = h('div.ppt-pane', { 'data-testid': 'anim-pane' });
  if (!list.length) { box.append(h('p.muted', 'لا حركات بعد. اختر طبقة ثم «إضافة حركة».')); return box; }
  list.forEach((a, i) => {
    const L = getLayer(p, a.layerId);
    const sc = sched.get(a.id);
    const sel = selectedAnim === a.id;
    const row = h('div.ppt-row' + (sel ? '.sel' : '') + (onlyLayerId && a.layerId !== onlyLayerId ? '.other' : ''), { dataset: { anim: a.id }, style: { '--kc': KINDS[a.kind].color } },
      h('span.ppt-handle', { title: 'اسحب لإعادة الترتيب', html: icon('dots', 16) }),
      h('span.ppt-num', String(i + 1)),
      h('i.kdot'),
      h('button.ppt-name', { type: 'button', onclick: () => { selectedAnim = sel ? null : a.id; if (!sel && L) { ed.select(L.id); } ed.emit('select'); } },
        h('strong', effectLabel(a)), h('small', `${L?.name || '؟'} · ${a.start === 'with' ? 'مع السابقة' : 'بعد السابقة'} · ${sc.t0.toFixed(1)}–${isFinite(sc.end) ? sc.end.toFixed(1) : '∞'} ث`)),
      btn('chevronUp', 'أبكر', () => move(ed, i, -1), { iconOnly: true, testid: 'anim-earlier', title: 'تحريك للأبكر' }),
      btn('chevronDown', 'أبطأ', () => move(ed, i, 1), { iconOnly: true, testid: 'anim-later', title: 'تحريك للأحدث' }));
    box.append(row);
    if (sel) box.append(settings(ed, a, sc));
  });
  setupPaneDrag(ed, box);
  return box;
}

function move(ed, i, d) {
  const arr = ed.project.anims, j = i + d;
  if (j < 0 || j >= arr.length) return;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  ed.commit(); ed.emit('select');
}

function setupPaneDrag(ed, box) {
  box.addEventListener('pointerdown', (e) => {
    const hd = e.target.closest('.ppt-handle');
    if (!hd) return;
    e.preventDefault();
    const row = hd.closest('.ppt-row');
    const id = row.dataset.anim;
    row.classList.add('dragging');
    const y0 = e.clientY;
    let over = null;
    const mv = (ev) => {
      row.style.transform = `translateY(${ev.clientY - y0}px)`;
      over = [...box.querySelectorAll('.ppt-row')].find((r) => r !== row && (() => { const b = r.getBoundingClientRect(); return ev.clientY >= b.top && ev.clientY <= b.bottom; })());
      for (const r of box.querySelectorAll('.ppt-row.target')) r.classList.remove('target');
      over?.classList.add('target');
    };
    const up = () => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up);
      row.style.transform = ''; row.classList.remove('dragging');
      if (!over) return;
      const arr = ed.project.anims;
      const i = arr.findIndex((a) => a.id === id), j = arr.findIndex((a) => a.id === over.dataset.anim);
      const [a] = arr.splice(i, 1); arr.splice(j, 0, a);
      ed.commit(); ed.emit('select');
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  });
  box.style.touchAction = 'pan-y';
}

function settings(ed, a, sc) {
  const def = effectDef(a.kind, a.effect);
  const set = (k, v) => { a[k] = v; const end = animsEnd(ed.project); if (end > ed.project.duration) ed.project.duration = Math.ceil((end + 0.5) * 2) / 2; ed.commit(); ed.emit('select'); };
  const num = (label, k, min, max, step, testid) => {
    const i = h('input.num', { type: 'number', min, max, step, value: a[k], 'aria-label': label, 'data-testid': testid, onchange: () => { const v = parseFloat(i.value); if (!isNaN(v)) set(k, Math.max(min, Math.min(max, v))); } });
    return h('label.field', h('span', label), i);
  };
  const box = h('div.ppt-set', { 'data-testid': 'anim-settings' });
  box.append(h('div.seg', { role: 'group', 'aria-label': 'البدء' }, [['after', 'بعد السابقة'], ['with', 'مع السابقة']].map(([id, l]) =>
    h('button', { type: 'button', 'aria-pressed': a.start === id, dataset: { start: id }, onclick: () => set('start', id) }, l))));
  box.append(timeStrip(ed, { target: () => (ed.project.anims.includes(a) ? animRange(ed, a) : null), testid: 'anim-range' }).el);
  if (def?.dirs) {
    const s = h('select', { 'aria-label': 'الاتجاه', 'data-testid': 'anim-dir', onchange: () => set('dir', s.value) }, def.dirs.map(([v, l]) => h('option', { value: v, selected: a.dir === v }, l)));
    box.append(h('label.field', h('span', 'الاتجاه'), s));
  }
  const rep = h('select', { 'aria-label': 'التكرار', 'data-testid': 'anim-repeat', onchange: () => set('repeat', rep.value === 'end' ? 'end' : +rep.value) },
    [[1, 'مرة واحدة'], [2, 'مرتان'], [3, '3 مرات'], [5, '5 مرات'], [10, '10 مرات'], ['end', 'حتى نهاية المشهد']].map(([v, l]) => h('option', { value: v, selected: String(a.repeat) === String(v) }, l)));
  box.append(h('label.field', h('span', 'التكرار'), rep));
  if (def?.color) {
    const c = h('input.color', { type: 'color', value: a.color || '#e63946', 'aria-label': 'اللون', onchange: () => set('color', c.value) });
    box.append(h('label.field.row', h('span', 'اللون'), c));
  }
  if (a.effect === 'growshrink') box.append(num('مقدار التكبير (×)', 'amount', 0.1, 5, 0.1, 'anim-amount'));
  box.append(h('div.btn-row',
    btn('play', 'معاينة', () => previewFrom(ed, Math.max(0, sc.t0 - 0.05)), { testid: 'anim-preview' }),
    btn('trash', 'حذف', () => { ed.project.anims = ed.project.anims.filter((x) => x.id !== a.id); selectedAnim = null; ed.commit(); ed.emit('select'); }, { cls: 'danger', testid: 'anim-delete' })));
  return box;
}

function actions(ed, layer) {
  return h('div.btn-row.ppt-actions',
    btn('play', 'معاينة', () => previewFrom(ed, 0), { testid: 'ppt-preview' }),
    layer ? btn('copy', 'نسخ الحركة', () => startPainter(ed, layer), { testid: 'anim-painter', title: 'انسخ حركات هذه الطبقة إلى طبقة أخرى' }) : '',
    btn('record', 'تسجيل', () => record(ed), { cls: 'primary', testid: 'ppt-record', title: 'تصدير فيديو، بخلفية شفافة إن كانت خلفية المشروع شفافة' }));
}

propSections.unshift((ed, layer) => h('section.sec.ppt-sec', { dataset: { sec: 'anims-add' } },
  h('h3', icon('star', 18), ' إضافة حركة'), picker(ed, layer)));
propSections.unshift((ed, layer) => h('section.sec.ppt-sec', { dataset: { sec: 'anims' } },
  h('h3', icon('layers', 18), ' جزء الحركات'), pane(ed, layer.id), actions(ed, layer)));
sceneSections.unshift((ed) => h('section.sec.ppt-sec', { dataset: { sec: 'anims' } },
  h('h3', icon('layers', 18), ' جزء الحركات'), pane(ed, null), actions(ed, null)));

// نسخ الحركة: بعد اختيار الطبقة الهدف
export function paintTo(ed, targetId) {
  const src = ed.animPainter;
  ed.animPainter = null;
  if (!src || src === targetId) return false;
  const copies = (ed.project.anims || []).filter((a) => a.layerId === src).map((a) => ({ ...JSON.parse(JSON.stringify(a)), id: uid('anm'), layerId: targetId }));
  ed.project.anims.push(...copies);
  const end = animsEnd(ed.project);
  if (end > ed.project.duration) ed.project.duration = Math.ceil((end + 0.5) * 2) / 2;
  ed.commit();
  toast(`نُسخت ${copies.length} حركة`);
  return true;
}

// المسار الحر: يُرسم على المشهد ثم يُعاين
stageTools.animpath = {
  down(e, pt, st) { if (!pendingPath) return; st.drawing = [[pt.x, pt.y]]; },
  move(e, pt, st) { if (st.drawing) { st.drawing.push([pt.x, pt.y]); st.invalidate(); } },
  up(e, pt, st) {
    const ed = st.ed, pts = st.drawing;
    st.drawing = null;
    if (!pendingPath || !pts || pts.length < 3) return;
    // تبسيط بسيط: نقطة كل 6 بكسل في المشروع
    const simp = [pts[0]];
    for (const q of pts) { const l = simp[simp.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 6) simp.push(q); }
    const layerId = pendingPath.layerId;
    pendingPath = null;
    ed.tool = 'select'; ed.emit('tool');
    ed.tryChange('مسار حر', (E) => addAnim(E, layerId, 'path', 'custom', { points: simp }), { group: 'pptadd' });
  },
  overlay(ctx, st) {
    st.drawSelection(ctx, true);
    if (!st.drawing) return;
    ctx.save(); ctx.setTransform(...st.view);
    ctx.strokeStyle = '#7fb2ff'; ctx.lineWidth = 3 / st.view[0];
    ctx.beginPath(); st.drawing.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
    ctx.restore();
  }
};
toolbarTools.push({ id: 'animpath', icon: 'path', label: 'رسم مسار حر للحركة', hidden: true, help: 'ارسم المسار الذي تسير عليه الطبقة ثم ✓ أو ✕' });

// علامات الحركات على مسار الطبقة في الخط الزمني
laneDecorators.push((lane, layer, tl) => {
  const list = (tl.ed.project.anims || []).filter((a) => a.layerId === layer.id);
  if (!list.length || !tl.pps) return;
  const sched = schedule(tl.ed.project);
  for (const a of list) {
    const sc = sched.get(a.id);
    const end = isFinite(sc.end) ? sc.end : tl.ed.project.duration;
    lane.append(h('div.tl-anim', { title: `${KINDS[a.kind].label}: ${effectLabel(a)}`, style: { left: tl.xOf(sc.t0) + 'px', width: Math.max(4, tl.xOf(end) - tl.xOf(sc.t0)) + 'px', background: KINDS[a.kind].color } }));
  }
});

// أدوات تبويب «جاهزة» على الجوال (كلمة واحدة لكل أداة)
const isoTool = (id, ic, label, secs, layer) => ({ tab: 'presets', id, icon: ic, label, iso: { secs, layer } });
tabTools.push(
  isoTool('anim-add', 'plus', 'إضافة', ['anims-add']),
  isoTool('anim-pane', 'list', 'قائمة', ['anims'], 'any'),
  { tab: 'presets', id: 'anim-chain', icon: 'chain', label: 'سلسلة', run: (sh) => chain(sh.ed) },
  { tab: 'presets', id: 'anim-painter', icon: 'copy', label: 'نسخ', run: (sh) => { const l = sh.ed.layer; if (!l) return toast('اختر طبقة'); startPainter(sh.ed, l); } },
  { tab: 'presets', id: 'ppt-preview', icon: 'play', label: 'معاينة', run: (sh) => previewFrom(sh.ed, 0) }
);

/** سلسلة بلمسة على عنصر واحد: دخول من الزاوية ← ثبات ← تحوّل (إن وُجد عنصر ثانٍ) ← انفجار */
export function chain(ed) {
  const l = ed.layer;
  if (!l) return toast('اختر طبقة');
  const other = ed.project.layers.find((x) => x.id !== l.id && !x.isCamera && x.id === l.morphTo) || null;
  ed.tryChange('سلسلة', (E) => {
    const p = E.project;
    p.anims = (p.anims || []).filter((a) => a.layerId !== l.id);
    for (const a of buildChain(l.id, { target: other?.id || null })) p.anims.push(a);
    const end = animsEnd(p);
    if (end > p.duration) p.duration = Math.ceil((end + 0.5) * 2) / 2;
    E.setTime(0, { snap: false });
  }, { group: 'chain' });
}

export { evalLayer };

// نسخ الحركة: يُطبَّق عند اختيار الطبقة الهدف
import { editorPlugins } from '../ui/editor.js';
editorPlugins.push((editor) => {
  const ed = editor.ed;
  ed.on('select', () => { if (ed.animPainter && ed.layer && ed.layer.id !== ed.animPainter) paintTo(ed, ed.layer.id); });
});
