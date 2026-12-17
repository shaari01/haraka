// لوحة الطبقات الرأسية للتابلت واللابتوب (مثل Procreate وPhotoshop): الأعلى في القائمة هو الأعلى في المشهد
import { addMenu } from './addmenu.js';
import { h, btn, clear, promptBox, menu } from './dom.js';
import { icon } from './icons.js';
import { renderFrame } from '../core/renderer.js';
import { uiMode } from './uimode.js';

export class LayersPanel {
  constructor(ed, editor) {
    this.ed = ed;
    this.editor = editor;
    this.list = h('div.lp-list', { role: 'list' });
    this.foot = h('div.lp-foot',
      btn('plus', 'إضافة', (e) => addMenu(this.editor, e.currentTarget, () => this.add()), { iconOnly: true, testid: 'lp-add', title: 'إضافة' }),
      btn('copy', 'تكرار', () => ed.layer && editor.props.duplicate(ed.layer), { iconOnly: true, testid: 'lp-dup', title: 'تكرار الطبقة' }),
      btn('chevronUp', 'للأمام', () => ed.layer && editor.props.reorder(ed.layer, 1), { iconOnly: true, testid: 'lp-up', title: 'للأمام' }),
      btn('chevronDown', 'للخلف', () => ed.layer && editor.props.reorder(ed.layer, -1), { iconOnly: true, testid: 'lp-down', title: 'للخلف' }),
      h('span.grow'),
      btn('trash', 'حذف', () => ed.layer && editor.props.remove(ed.layer), { iconOnly: true, cls: 'danger', testid: 'lp-del', title: 'حذف الطبقة' }));
    this.el = h('section.layers-panel', { 'data-testid': 'layers-panel', 'aria-label': 'الطبقات' }, this.list, this.foot);
    this.render();
  }

  add() {
    if (uiMode() === 'laptop') { this.editor.workspace.classList.remove('lib-hidden'); this.editor.library.el.querySelector('[data-testid=import]')?.focus(); requestAnimationFrame(() => this.editor.stage.resize()); }
    else this.editor.togglePanel('library');
  }

  schedule() { clearTimeout(this.t); this.t = setTimeout(() => this.render(), 120); }

  render() {
    const ed = this.ed, p = ed.project;
    clear(this.list);
    const layers = p.layers.filter((l) => !l.isCamera).slice().reverse();
    if (!layers.length) this.list.append(h('p.muted.lp-empty', 'لا طبقات بعد. اضغط + لإضافة عنصر.'));
    for (const l of layers) {
      const sel = ed.selectedLayerId === l.id;
      const c = h('canvas.lp-th', { width: 40, height: 40 });
      const name = h('span.lp-name', l.name);
      const row = h('div.lp-row' + (sel ? '.sel' : '') + (l.visible ? '' : '.off'), { role: 'listitem', 'data-id': l.id, 'data-testid': 'lp-row', title: l.name, tabIndex: 0,
        onclick: (e) => { if (this.justDragged || e.target.closest('button')) return; ed.select(l.id); },
        ondblclick: async (e) => { if (e.target.closest('button')) return; const v = await promptBox('اسم الطبقة', l.name); if (v) { l.name = v; ed.commit(); } },
        oncontextmenu: (e) => { e.preventDefault(); ed.select(l.id); this.rowMenu(row, l); } },
        h('span.lp-grip', { html: icon('dots', 14), 'aria-hidden': 'true' }),
        c, name,
        h('button.lp-ic' + (l.locked ? '.on' : ''), { type: 'button', 'aria-label': l.locked ? 'إلغاء القفل' : 'قفل', title: l.locked ? 'إلغاء القفل' : 'قفل', 'data-testid': 'lp-lock', html: icon('lock', 14), onclick: () => { l.locked = !l.locked; ed.commit(); } }),
        h('button.lp-ic', { type: 'button', 'aria-label': l.visible ? 'إخفاء' : 'إظهار', title: l.visible ? 'إخفاء' : 'إظهار', 'data-testid': 'lp-eye', html: icon(l.visible ? 'eye' : 'eyeOff', 15), onclick: () => { l.visible = !l.visible; ed.commit(); } }));
      this.list.append(row);
      this.thumb(c, l);
    }
    this.setupDrag();
  }

  rowMenu(anchor, l) {
    const ed = this.ed, props = this.editor.props;
    menu(anchor, [
      { icon: 'copy', label: 'تكرار', onClick: () => props.duplicate(l) },
      { icon: 'pen', label: 'إعادة التسمية', onClick: async () => { const v = await promptBox('اسم الطبقة', l.name); if (v) { l.name = v; ed.commit(); } } },
      { icon: l.visible ? 'eyeOff' : 'eye', label: l.visible ? 'إخفاء' : 'إظهار', onClick: () => { l.visible = !l.visible; ed.commit(); } },
      { icon: 'lock', label: l.locked ? 'إلغاء القفل' : 'قفل', onClick: () => { l.locked = !l.locked; ed.commit(); } },
      '-',
      { icon: 'trash', label: 'حذف', danger: true, onClick: () => props.remove(l) }
    ]);
  }

  thumb(c, l) {
    const p = this.ed.project, g = c.getContext('2d');
    g.fillStyle = '#2A2A2A'; g.fillRect(0, 0, 40, 40);
    try {
      const k = 40 / Math.max(p.width, p.height);
      const w = Math.max(1, Math.round(p.width * k)), hh = Math.max(1, Math.round(p.height * k));
      const off = document.createElement('canvas'); off.width = w; off.height = hh;
      renderFrame(off.getContext('2d'), { ...p, background: null, layers: [l] }, this.ed.time, { cache: this.ed.cache, lowRes: true, transparent: true, preview: true });
      g.drawImage(off, (40 - w) / 2, (40 - hh) / 2);
    } catch { /* المصغرة اختيارية */ }
  }

  /** السحب من المقبض (أو ضغطة مطولة باللمس) لإعادة الترتيب رأسيًا */
  setupDrag() {
    if (this.dragReady) return;
    this.dragReady = true;
    const list = this.list;
    list.addEventListener('pointerdown', (e) => {
      const row = e.target.closest('.lp-row');
      if (!row || e.target.closest('button')) return;
      const fromGrip = !!e.target.closest('.lp-grip');
      const y0 = e.clientY, x0 = e.clientX;
      let drag = null, timer = null;
      const startDrag = () => { drag = { id: row.dataset.id, row, y0 }; row.classList.add('dragging'); navigator.vibrate?.(12); };
      if (fromGrip) { startDrag(); e.preventDefault(); } else if (e.pointerType !== 'mouse') timer = setTimeout(startDrag, 380);
      const mv = (ev) => {
        if (!drag) {
          if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { clearTimeout(timer); if (e.pointerType === 'mouse' && Math.abs(ev.clientY - y0) > 8) startDrag(); else return; }
          else return;
        }
        drag.row.style.transform = `translateY(${ev.clientY - drag.y0}px)`;
        const over = document.elementsFromPoint(ev.clientX, ev.clientY).find((el) => el.classList?.contains('lp-row') && el !== drag.row);
        for (const el of list.querySelectorAll('.lp-row.target')) el.classList.remove('target');
        over?.classList.add('target');
        drag.over = over?.dataset.id || null;
      };
      const up = () => {
        clearTimeout(timer);
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (!drag) return;
        const d = drag; drag = null;
        this.justDragged = true; setTimeout(() => { this.justDragged = false; }, 50);
        if (d.over) this.move(d.id, d.over); else this.render();
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    list.addEventListener('touchmove', (e) => { if (list.querySelector('.lp-row.dragging')) e.preventDefault(); }, { passive: false });
  }

  move(id, targetId) {
    const arr = this.ed.project.layers;
    const i = arr.findIndex((l) => l.id === id), j = arr.findIndex((l) => l.id === targetId);
    if (i < 0 || j < 0 || i === j) return this.render();
    const [l] = arr.splice(i, 1);
    arr.splice(j, 0, l);
    this.ed.commit();
  }
}
