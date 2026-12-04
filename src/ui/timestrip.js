// شريط الزمن «من، إلى»: يعرض المشهد كاملًا (لقطات مصغرة وكل العناصر) ومقبضين يُسحبان لضبط البداية والنهاية
// بدل عدادات الأرقام القديمة (على غرار VivaVideo)
import { h } from './dom.js';
import { renderFrame } from '../core/renderer.js';
import { snapToFrame } from '../core/keyframes.js';
import { schedule } from '../core/pptanim.js';

const fmt = (t) => (Math.round(t * 10) / 10).toFixed(1);

/** مدى ظهور الطبقة نفسها */
export function layerRange(ed, l, color = '#2ec4b6') {
  if (!l) return null;
  const p = ed.project;
  return {
    color, label: l.name,
    s: l.start || 0, e: l.end == null ? p.duration : Math.min(l.end, p.duration),
    set(s, e) { l.start = s; l.end = e >= p.duration - 1e-6 ? null : e; }
  };
}

/** مدى حركة جاهزة (من schedule): البداية تغيّر التأخير، والنهاية تغيّر المدة */
export function animRange(ed, a, color = '#ff9f43') {
  const sc = schedule(ed.project).get(a.id);
  if (!sc) return null;
  const reps = isFinite(sc.reps) ? sc.reps : 1;
  const base = sc.t0 - (+a.delay || 0);
  return {
    color, label: a.effect,
    s: sc.t0, e: isFinite(sc.end) ? sc.end : sc.t0 + sc.dur,
    set(s, e) { a.delay = Math.max(0, Math.round((s - base) * 1000) / 1000); a.dur = Math.max(0.05, Math.round(((e - s) / reps) * 1000) / 1000); }
  };
}

/** مدى عام {start, dur} أو {start, end} على كائن */
export function objRange(obj, { endKey = null, durKey = 'dur', color = '#b08cff', move = false, len = null } = {}) {
  const s0 = +obj.start || 0;
  return {
    color, move,
    s: s0, e: endKey ? (+obj[endKey] || s0 + 1) : s0 + (len ?? (+obj[durKey] || 1)),
    set(s, e) { obj.start = Math.round(s * 1000) / 1000; if (endKey) obj[endKey] = Math.round(e * 1000) / 1000; else if (len == null) obj[durKey] = Math.max(0.05, Math.round((e - s) * 1000) / 1000); }
  };
}

/**
 * timeStrip(ed, {target, film, others, testid})
 * target(): {s, e, color, set(s, e), move?} أو null
 */
export function timeStrip(ed, { target = () => null, film = false, others = true, testid = 'time-strip', keep = false } = {}) {
  const canvas = film ? h('canvas.ts-film') : null;
  const othersEl = h('div.ts-others');
  const hs = h('div.ts-h.s', { role: 'slider', 'aria-label': 'من', 'data-testid': testid + '-start' });
  const he = h('div.ts-h.e', { role: 'slider', 'aria-label': 'إلى', 'data-testid': testid + '-end' });
  const range = h('div.ts-range', { 'data-testid': testid + '-range' }, hs, he);
  const head = h('div.ts-head');
  const time = h('output.ts-time', { 'data-testid': testid + '-time' });
  const track = h('div.ts-track', canvas, othersEl, range, head);
  const el = h('div.tstrip' + (film ? '.film' : ''), { 'data-testid': testid, dir: 'ltr' }, time, track);
  let cur = null, filmKey = '', filmTimer = 0;

  const dur = () => Math.max(0.1, ed.project.duration);
  const pct = (t) => (Math.max(0, Math.min(dur(), t)) / dur()) * 100 + '%';
  const tAt = (x) => { const r = track.getBoundingClientRect(); return Math.max(0, Math.min(dur(), ((x - r.left) / Math.max(1, r.width)) * dur())); };
  const snap = (t) => snapToFrame(t, ed.project.fps || 30);

  function place() {
    head.style.left = pct(ed.time);
    time.textContent = cur ? `${fmt(cur.s)} → ${fmt(cur.e)}` : fmt(ed.time);
    time.style.setProperty('--x', pct(ed.time));
    if (!cur) { range.hidden = true; return; }
    range.hidden = false;
    range.style.left = pct(cur.s);
    range.style.width = `calc(${pct(cur.e)} - ${pct(cur.s)})`;
    range.style.setProperty('--c', cur.color || 'var(--accent)');
    range.classList.toggle('move', !!cur.move);
  }

  function drawOthers() {
    othersEl.textContent = '';
    if (!others) return;
    const p = ed.project;
    const sel = ed.layer?.id;
    const rows = p.layers.filter((l) => l.id !== sel && l.visible !== false).slice(-6);
    rows.forEach((l, i) => {
      const s = l.start || 0, e = l.end == null ? p.duration : l.end;
      othersEl.append(h('i', { title: l.name, style: { left: pct(s), width: `calc(${pct(e)} - ${pct(s)})`, top: 3 + i * 4 + 'px' } }));
    });
  }

  function drawFilm(force) {
    if (!canvas || !el.isConnected) return;
    const p = ed.project;
    const r = track.getBoundingClientRect();
    if (r.width < 10) return;
    const key = ed.history?.current?.length + ':' + p.layers.length + ':' + Math.round(r.width) + ':' + p.duration;
    if (!force && key === filmKey) return;
    filmKey = key;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const H = Math.round(r.height * dpr), W = Math.round(r.width * dpr);
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d');
    g.fillStyle = '#1d1d1d'; g.fillRect(0, 0, W, H);
    const tw = Math.max(8, Math.round(H * p.width / p.height));
    const n = Math.max(1, Math.ceil(W / tw));
    const tmp = document.createElement('canvas'); tmp.width = Math.max(8, Math.round(tw)); tmp.height = H;
    const tg = tmp.getContext('2d');
    for (let i = 0; i < n; i++) {
      const t = Math.min(p.duration, ((i + 0.5) / n) * p.duration);
      try {
        tg.setTransform(1, 0, 0, 1, 0, 0); tg.clearRect(0, 0, tmp.width, tmp.height);
        tg.setTransform(tmp.width / p.width, 0, 0, tmp.height / p.height, 0, 0);
        renderFrame(tg, p, t, { cache: ed.cache, lowRes: true });
      } catch { /* لقطة فاشلة لا توقف الشريط */ }
      g.drawImage(tmp, i * tw, 0);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(i * tw + tw - 1, 0, 1, H);
    }
  }
  // اللقطات المصغرة تُرسم في وقت الفراغ فقط، بعد توقف التعديل
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1));
  const scheduleFilm = () => { clearTimeout(filmTimer); filmTimer = setTimeout(() => idle(() => { if (!ed.playing && !el.classList.contains('dragging')) drawFilm(); }, { timeout: 1500 }), 600); };

  function refresh() { cur = target(); place(); drawOthers(); scheduleFilm(); }

  // سحب: المقبضان يضبطان «من، إلى»، والشريط نفسه يحرّك المؤشر (أو ينقل المدى كله إن كان قابلًا للنقل)
  function drag(e, mode) {
    e.preventDefault(); e.stopPropagation();
    const pid = e.pointerId;
    try { e.currentTarget.setPointerCapture(pid); } catch {}
    const t0 = tAt(e.clientX);
    const c = cur && { ...cur };
    const minLen = 1 / (ed.project.fps || 30);
    el.classList.add('dragging');
    const mv = (ev) => {
      if (ev.pointerId !== pid) return;
      const t = snap(tAt(ev.clientX));
      if (mode === 'scrub' || !c) { ed.setTime(t); return; }
      let s = c.s, en = c.e;
      if (mode === 's') s = Math.min(t, en - minLen);
      else if (mode === 'e') en = Math.max(t, s + minLen);
      else { const d = snap(t - snap(t0)); s = Math.max(0, Math.min(dur() - (c.e - c.s), c.s + d)); en = s + (c.e - c.s); }
      cur.set(Math.max(0, s), Math.min(dur(), en));
      cur = target() || cur; place();
      ed.setTime(mode === 'e' ? en : s);
      ed.live();
    };
    const up = (ev) => {
      if (ev.pointerId !== pid) return;
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      el.classList.remove('dragging');
      if (mode !== 'scrub' && c) ed.commit();
    };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    mv(e);
  }
  hs.addEventListener('pointerdown', (e) => drag(e, 's'));
  he.addEventListener('pointerdown', (e) => drag(e, 'e'));
  range.addEventListener('pointerdown', (e) => { if (e.target === range) drag(e, cur?.move ? 'move' : 'scrub'); });
  track.addEventListener('pointerdown', (e) => { if (e.target === track || e.target === canvas || e.target === head || e.target.parentNode === othersEl || e.target === othersEl) drag(e, 'scrub'); });

  // الشرائط داخل الأقسام تُعاد بناؤها مع كل رسم: تُفصل تلقائيًا حين تخرج من الصفحة
  let mounted = false;
  const guard = (f) => () => { if (el.isConnected) { mounted = true; f(); } else if (mounted && !keep) api.destroy(); };
  const offs = [ed.on('time', guard(place)), ed.on('change', guard(refresh)), ed.on('select', guard(refresh))];
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { place(); scheduleFilm(); }) : null;
  ro?.observe(track);
  requestAnimationFrame(refresh);
  el._target = () => target();
  const api = {
    el, refresh, redraw: () => drawFilm(true),
    setTarget(fn) { target = fn; refresh(); },
    destroy() { for (const f of offs) f(); ro?.disconnect(); clearTimeout(filmTimer); el.remove(); }
  };
  return api;
}
