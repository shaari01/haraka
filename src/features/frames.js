// الوضع 2: واجهة الإطارات والطبقات كما في Photoshop
import { h, btn, clear, toast, menu, promptBox } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { propSections, sceneSections } from '../ui/props.js';
import { overlays } from '../ui/stage.js';
import { editorPlugins } from '../ui/editor.js';
import { tabTools, tabPanels } from '../ui/mobile.js';
import { renderFrame, scratchCanvas } from '../core/renderer.js';
import { uid } from '../core/math.js';
import { FRAME_KEYS, FRAME_DURS, LOOPS, hasFrames, frameTimes, frameIndexAt, insertFrame, deleteFrame, propagate, tween, stateOf, setFrameState, syncFrames } from '../core/frames.js';

const durLabel = (d) => (d === 0 ? 'بلا تأخير' : `${d} ث`);

/** قيمة الطبقة الكاملة في إطار (الأساس + المحفوظ للإطار) */
export function fullState(l, frameId) {
  const base = {};
  for (const k of FRAME_KEYS) base[k] = l.props[k];
  return { ...base, ...(stateOf(l, frameId) || {}) };
}

export function goFrame(ed, i) {
  const p = ed.project;
  const { starts } = frameTimes(p);
  i = Math.max(0, Math.min(p.frameList.length - 1, i));
  ed.editor?.stop();
  ed.setTime(starts[i] + 1e-4, { snap: false });
}

export function enableFrames(ed) {
  const p = ed.project;
  if (hasFrames(p)) return;
  p.frameList = [{ id: uid('frm'), dur: 0.1 }];
  p.frameLoop ||= 'forever';
  ed.commit();
  goFrame(ed, 0);
  ed.emit('select');
}

export const actions = {
  add(ed) { const i = ed.frameIndex; const f = insertFrame(ed.project, i); ed.commit(); goFrame(ed, i + 1); toast(`إطار جديد ${i + 2}: حرّك الطبقات إلى مكانها فيه`); return f; },
  duplicate(ed) { const i = ed.frameIndex; insertFrame(ed.project, i); ed.commit(); goFrame(ed, i + 1); },
  remove(ed) { const i = ed.frameIndex; if (!deleteFrame(ed.project, i)) return toast('يبقى إطار واحد على الأقل'); ed.commit(); goFrame(ed, i - 1); },
  setDur(ed, d) { const f = ed.frame; if (!f) return; f.dur = d; ed.commit(); goFrame(ed, ed.project.frameList.indexOf(f)); },
  async customDur(ed) {
    const v = await promptBox('مدة الإطار بالثواني', String(ed.frame?.dur ?? 0.1));
    const d = parseFloat(v);
    if (!isNaN(d) && d >= 0) actions.setDur(ed, Math.min(60, d));
  },
  propagate(ed, all) {
    const l = ed.layer;
    if (!all && !l) return toast('اختر طبقة، أو انشر كل الطبقات');
    propagate(ed.project, ed.frameIndex, all ? null : [l.id]);
    ed.commit();
    toast(all ? 'نُشرت حالة كل الطبقات إلى كل الإطارات' : `نُشرت حالة «${l.name}» إلى كل الإطارات`);
  },
  toggleVisible(ed) {
    const l = ed.layer, f = ed.frame;
    if (!l || !f) return toast('اختر طبقة أولًا');
    const wasHidden = stateOf(l, f.id)?.visible === false;
    if (wasHidden) delete l.frames[f.id].visible;
    else setFrameState(l, f.id, 'visible', false);
    ed.commit();
  },
  setLoop(ed, v) { ed.project.frameLoop = v; ed.commit(); },
  onion(ed) { ed.onion = !ed.onion; ed.editor?.stage.invalidate(); ed.emit('select'); toast(ed.onion ? 'قشرة البصل: الإطار السابق يظهر شفافًا' : 'أُخفيت قشرة البصل'); },
  tweenTry(ed, to, count) {
    const a = ed.frameIndex;
    if (to === a) return toast('اختر إطارًا آخر');
    ed.tryChange(`${count} إطارًا وسيطًا`, (E) => {
      tween(E.project, a, to, count, fullState);
      syncFrames(E.project);
      goFrame(E, Math.min(a, to));
    }, { group: 'tween' });
  }
};

// ——— شريط الإطارات المرقّم ———
function strip(ed) {
  const p = ed.project;
  const box = h('div.fr-strip', { 'data-testid': 'frame-strip', dir: 'rtl' });
  const cur = ed.frameIndex;
  const { starts } = frameTimes(p);
  p.frameList.forEach((f, i) => {
    const c = h('canvas', { width: 56, height: 42 });
    const th = h('button.fr-th' + (i === cur ? '.on' : ''), { type: 'button', 'data-testid': 'frame-th', title: `الإطار ${i + 1} (${durLabel(f.dur)})`, onclick: () => goFrame(ed, i),
      oncontextmenu: (e) => { e.preventDefault(); goFrame(ed, i); frameMenu(ed, e.currentTarget); } },
      c, h('span.fr-n', String(i + 1)), h('small.fr-d', durLabel(f.dur)));
    box.append(th);
    queueThumb(ed, c, starts[i] + 1e-4);
  });
  box.append(btn('plus', 'إطار جديد', () => actions.add(ed), { iconOnly: true, cls: 'fr-add', testid: 'frame-add', title: 'إطار جديد (ينسخ الحالي)' }));
  requestAnimationFrame(() => box.querySelector('.fr-th.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }));
  return box;
}

let thumbQ = [], thumbTimer = null;
function queueThumb(ed, c, t) {
  thumbQ.push([ed, c, t]);
  clearTimeout(thumbTimer);
  thumbTimer = setTimeout(() => {
    const q = thumbQ; thumbQ = [];
    for (const [E, cv, tt] of q.slice(-80)) {
      if (!cv.isConnected) continue;
      const p = E.project;
      const g = cv.getContext('2d');
      const k = Math.min(56 / p.width, 42 / p.height);
      const w = Math.max(1, Math.round(p.width * k)), hh = Math.max(1, Math.round(p.height * k));
      g.fillStyle = '#2A2A2A'; g.fillRect(0, 0, 56, 42);
      const off = scratchCanvas(w, hh, 3);
      try { renderFrame(off.getContext('2d'), p, tt, { cache: E.cache, outW: w, outH: hh }); g.drawImage(off, (56 - w) / 2, (42 - hh) / 2); } catch {}
    }
  }, 60);
}

function frameMenu(ed, anchor) {
  menu(anchor, [
    { icon: 'copy', label: 'تكرار الإطار', onClick: () => actions.duplicate(ed) },
    { icon: 'film', label: 'إطارات وسيطة…', onClick: () => tweenDialog(ed) },
    '-',
    { icon: 'trash', label: 'حذف الإطار', danger: true, onClick: () => actions.remove(ed) }
  ]);
}

function tweenForm(ed) {
  const p = ed.project, cur = ed.frameIndex;
  const to = h('select', { 'aria-label': 'الإطار الثاني', 'data-testid': 'tween-to' },
    p.frameList.map((f, i) => (i === cur ? '' : h('option', { value: i, selected: i === (cur + 1 < p.frameList.length ? cur + 1 : cur - 1) }, `الإطار ${i + 1}`))));
  const count = h('input.num', { type: 'number', min: 1, max: 200, value: 10, 'aria-label': 'عدد الإطارات الوسيطة', 'data-testid': 'tween-count' });
  return h('div.fr-tween',
    h('p.muted', `من الإطار ${cur + 1} إلى:`),
    h('div.ppt-grid', h('label.field', h('span', 'الإطار الثاني'), to), h('label.field', h('span', 'العدد'), count)),
    btn('film', 'معاينة الإطارات الوسيطة', () => actions.tweenTry(ed, +to.value, Math.max(1, Math.min(200, parseInt(count.value) || 1))), { cls: 'primary', testid: 'tween-go' }));
}
function tweenDialog(ed) {
  if (ed.project.frameList.length < 2) return toast('أضف إطارًا ثانيًا أولًا');
  // على الجوال صفحة العزل، وعلى غيره قسم في الخصائص
  if (ed.editor?.mobile && document.documentElement.classList.contains('ui-mobile')) ed.editor.mobile.enterIso({ label: 'إطارات وسيطة', iso: { secs: ['frames-tween'], layer: 'any' } });
  else document.querySelector('[data-sec="frames-tween"]')?.scrollIntoView({ block: 'center' });
}

function controls(ed) {
  const p = ed.project, f = ed.frame, l = ed.layer;
  const durSel = h('select', { 'aria-label': 'مدة الإطار', 'data-testid': 'frame-dur', onchange: () => (durSel.value === 'custom' ? actions.customDur(ed) : actions.setDur(ed, +durSel.value)) },
    FRAME_DURS.map((d) => h('option', { value: d, selected: f?.dur === d }, durLabel(d))),
    !FRAME_DURS.includes(f?.dur) ? h('option', { value: f?.dur, selected: true }, durLabel(f?.dur)) : '',
    h('option', { value: 'custom' }, 'مخصص…'));
  const loop = h('div.seg', { role: 'group', 'aria-label': 'تكرار التشغيل' }, LOOPS.map(([v, lab]) =>
    h('button', { type: 'button', 'aria-pressed': (p.frameLoop || 'forever') === v, dataset: { loop: v }, onclick: () => actions.setLoop(ed, v) }, lab)));
  const vis = l && f ? stateOf(l, f.id)?.visible !== false : true;
  return h('div.fr-ctl',
    h('div.btn-row.fr-transport',
      btn('first', 'الأول', () => goFrame(ed, 0), { iconOnly: true, testid: 'frame-first' }),
      btn('prev', 'السابق', () => goFrame(ed, ed.frameIndex - 1), { iconOnly: true, testid: 'frame-prev' }),
      btn(ed.playing ? 'pause' : 'play', 'تشغيل', () => ed.emit('toggle-play'), { iconOnly: true, cls: 'primary round', testid: 'frame-play' }),
      btn('next', 'التالي', () => goFrame(ed, ed.frameIndex + 1), { iconOnly: true, testid: 'frame-next' }),
      h('span.fr-pos', `${ed.frameIndex + 1} / ${p.frameList.length}`)),
    h('div.btn-row',
      btn('plus', 'إطار جديد', () => actions.add(ed), { testid: 'frame-new' }),
      btn('copy', 'تكرار', () => actions.duplicate(ed), { testid: 'frame-dup' }),
      btn('trash', 'حذف', () => actions.remove(ed), { cls: 'danger', testid: 'frame-del' })),
    h('label.field', h('span', 'مدة الإطار'), durSel),
    l ? h('label.field.row', h('input', { type: 'checkbox', checked: vis, 'data-testid': 'frame-visible', onchange: () => actions.toggleVisible(ed) }), h('span', `«${l.name}» ظاهرة في هذا الإطار`)) : '',
    h('div.btn-row',
      btn('layers', 'نشر الطبقة لكل الإطارات', () => actions.propagate(ed, false), { testid: 'frame-propagate', title: 'انسخ حالة الطبقة المختارة في هذا الإطار إلى كل الإطارات' }),
      btn('layers', 'نشر الكل', () => actions.propagate(ed, true), { testid: 'frame-propagate-all' })),
    h('div.btn-row', btn('onion', 'قشرة البصل', () => actions.onion(ed), { cls: ed.onion ? 'active' : '', testid: 'frame-onion' })),
    h('span.field-label', 'تكرار التشغيل'), loop,
    h('p.muted', 'الطبقة واحدة: في كل إطار يتغير موضعها أو ظهورها أو شفافيتها فقط. حرّكها على المشهد فيُحفظ ذلك للإطار الحالي.'));
}

function section(ed) {
  const sec = h('section.sec.fr-sec', { dataset: { sec: 'frames' } }, h('h3', icon('film', 18), ' الإطارات'));
  if (!hasFrames(ed.project)) {
    sec.append(h('p.muted', 'حرّك الطبقات إطارًا بإطار كما في Photoshop، دون نسخ أي طبقة.'), btn('film', 'تفعيل الإطارات', () => enableFrames(ed), { cls: 'primary', testid: 'frames-enable' }));
    return sec;
  }
  sec.append(strip(ed), controls(ed));
  return sec;
}
const tweenSec = (ed) => (hasFrames(ed.project) && ed.project.frameList.length > 1 ? h('section.sec', { dataset: { sec: 'frames-tween' } }, h('h3', icon('film', 18), ' إطارات وسيطة (Tween)'), tweenForm(ed)) : null);

propSections.unshift((ed) => section(ed), (ed) => tweenSec(ed));
sceneSections.unshift((ed) => section(ed), (ed) => tweenSec(ed));

// قشرة البصل: الإطار السابق شفافًا تحت الحالي
overlays.push((ctx, st) => {
  const ed = st.ed, p = ed.project;
  if (!ed.onion || !hasFrames(p) || ed.playing) return;
  const i = ed.frameIndex;
  if (i < 1) return;
  const { starts } = frameTimes(p);
  const W = ctx.canvas.width, H = ctx.canvas.height;
  const off = scratchCanvas(W, H, 4);
  const o = off.getContext('2d');
  renderFrame(o, { ...p, background: null }, starts[i - 1] + 1e-4, { cache: ed.cache, viewMatrix: st.view, outW: W, outH: H, transparent: true, preview: true });
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.globalCompositeOperation = 'source-atop';
  o.fillStyle = 'rgba(255,60,90,.55)';
  o.fillRect(0, 0, W, H);
  o.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.35; ctx.drawImage(off, 0, 0); ctx.restore();
});

// تحديث الشريط مع الزمن
editorPlugins.push((editor) => {
  const ed = editor.ed;
  let last = -2;
  ed.on('time', () => {
    const i = ed.frameIndex;
    if (i === last || ed.playing) { last = i; return; }
    last = i;
    if (hasFrames(ed.project)) { editor.props.render(); editor.mobile?.renderTools(); }
  });
  ed.on('play', () => { if (hasFrames(ed.project)) editor.mobile?.renderTools(); });
  let t = null;
  ed.on('change', () => { if (editor.mobile?.tab !== 'frames') return; clearTimeout(t); t = setTimeout(() => editor.mobile.renderTools(), 150); });
});

// الجوال: شريط الإطارات فوق أدوات التبويب
tabPanels.push({ tab: 'frames', el: (sh) => (hasFrames(sh.ed.project) ? strip(sh.ed) : null) });
const T = (id, ic, label, run, extra = {}) => ({ tab: 'frames', id, icon: ic, label, when: (sh) => (id === 'frames-enable') !== hasFrames(sh.ed.project), run: (sh) => run(sh.ed, sh), ...extra });
tabTools.push(
  T('frames-enable', 'film', 'تفعيل الإطارات', (ed) => enableFrames(ed)),
  T('frame-new', 'plus', 'إطار جديد', (ed) => actions.add(ed)),
  T('frame-dup', 'copy', 'تكرار', (ed) => actions.duplicate(ed)),
  T('frame-del', 'trash', 'حذف', (ed) => actions.remove(ed)),
  T('frame-dur', 'timeline', 'المدة', (ed, sh) => menu(sh.tools.querySelector('[data-testid=mt-frame-dur]'), [...FRAME_DURS.map((d) => ({ label: durLabel(d), testid: 'fdur-' + d, onClick: () => actions.setDur(ed, d) })), { label: 'مخصص…', onClick: () => actions.customDur(ed) }])),
  T('frame-visible', 'eye', 'ظهور الطبقة', (ed) => actions.toggleVisible(ed)),
  T('frame-tween', 'film', 'إطارات وسيطة', (ed) => tweenDialog(ed)),
  T('frame-propagate', 'layers', 'نشر للكل', (ed) => actions.propagate(ed, !ed.layer)),
  T('frame-onion', 'onion', 'قشرة البصل', (ed, sh) => { actions.onion(ed); sh.renderTools(); }, { isActive: (sh) => !!sh.ed.onion }),
  T('frame-loop', 'loop', 'التكرار', (ed, sh) => menu(sh.tools.querySelector('[data-testid=mt-frame-loop]'), LOOPS.map(([v, lab]) => ({ label: lab, testid: 'floop-' + v, onClick: () => actions.setLoop(ed, v) }))))
);
