// واجهتا التابلت (مثل Procreate Dreams) واللابتوب (مثل Photoshop). العناصر تُبنى مرة وتظهر بحسب صنف الواجهة على html.
import { h, btn, clear, toast, menu, modal } from './dom.js';
import { icon } from './icons.js';
import { editorPlugins, toolbarTools } from './editor.js';
import { installTooltips } from './tooltip.js';
import { TABS } from './mobile.js';
import { LayersPanel } from './layerspanel.js';
import { renderFrame } from '../core/renderer.js';
import { uiMode, onUiChange, isMobile } from './uimode.js';
import { openExportDialog } from './exportDialog.js';
import { nav } from './nav.js';
import { keymap, openShortcuts, runAction, ACTIONS } from './keymap.js';
import { pasteKeys, copyKeys } from '../features/keytools.js';
import { loadProject } from '../storage/db.js';

const isTablet = () => uiMode() === 'tablet';
const isLaptop = () => uiMode() === 'laptop';

// ——— شريحة جانبية رأسية (مثل Procreate): سحب رأسي مقصود فقط ———
function vSlider({ label, min, max, get, set, done, testid }) {
  const track = h('div.vs-track'), fill = h('div.vs-fill'), knob = h('div.vs-knob');
  const el = h('div.vslider', { title: label, 'aria-label': label, role: 'slider', 'data-testid': testid, tabIndex: 0 }, track, h('span.vs-label', label));
  track.append(fill, knob);
  const draw = () => { const v = get(); if (v == null) { el.classList.add('off'); return; } el.classList.remove('off'); const p = (v - min) / (max - min); fill.style.height = (Math.max(0, Math.min(1, p)) * 100) + '%'; knob.style.bottom = `calc(${Math.max(0, Math.min(1, p)) * 100}% - 9px)`; el.setAttribute('aria-valuenow', Math.round(v * 100) / 100); };
  let drag = null;
  track.addEventListener('pointerdown', (e) => { if (get() == null) return; track.setPointerCapture(e.pointerId); drag = { y0: e.clientY, v0: get(), hgt: track.getBoundingClientRect().height }; e.preventDefault(); });
  track.addEventListener('pointermove', (e) => { if (!drag) return; const v = drag.v0 + (drag.y0 - e.clientY) / drag.hgt * (max - min); set(Math.max(min, Math.min(max, v))); draw(); });
  const end = () => { if (drag) { drag = null; done(); } };
  track.addEventListener('pointerup', end); track.addEventListener('pointercancel', end);
  el.addEventListener('keydown', (e) => { if (get() == null) return; const d = (e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0) * (max - min) / 50; if (d) { e.preventDefault(); set(Math.max(min, Math.min(max, get() + d))); draw(); done(); } });
  el.style.touchAction = 'none';
  return { el, draw };
}

class Shells {
  constructor(editor) {
    this.editor = editor;
    this.ed = editor.ed;
    const ed = this.ed;
    this.tab = editor.mobile?.tab || 'elements';
    this.layersPanel = new LayersPanel(ed, editor);
    this.buildTablet();
    this.buildLaptop();
    this.bindContext();
    this.bindPen();
    installTooltips();
    const sync = () => this.place();
    this.offUi = onUiChange(sync);
    ed.on('destroy', () => this.offUi?.());
    ed.on('select', () => { this.sliders.forEach((s) => s.draw()); this.updateStatus(); this.layersPanel.render(); });
    ed.on('change', () => { if (isMobile()) return; if (this.craf) return; this.craf = requestAnimationFrame(() => { this.craf = 0; this.sliders.forEach((s) => s.draw()); this.layersPanel.schedule(); this.renderHistory(); this.updateStatus(); this.navDirty = true; }); });
    ed.on('time', () => { this.sliders.forEach((s) => s.draw()); this.updateStatus(); this.navDirty = true; });
    ed.on('tool', () => { this.renderTabletTools(); this.updateOptions(); });
    ed.on('history', () => this.renderHistory());
    ed.on('render', () => { this.navDirty = true; });
    this.place();
    const loop = () => { if (this.navDirty && isLaptop()) { this.navDirty = false; this.drawNavigator(); } this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
    ed.on('destroy', () => cancelAnimationFrame(this.raf));
  }

  /** ينقل لوحة الخصائص ولوحة الطبقات إلى مكانهما في الواجهة الحالية */
  place() {
    const e = this.editor;
    if (e.mobile?.iso) return;
    if (e.mobile && this.lastUi !== uiMode()) { e.mobile.panelFilter = null; this.lastUi = uiMode(); }
    // شريط الأدوات: عمود رأسي على اللابتوب (مثل Photoshop)، وفي أعلى المعاينة في غيره
    if (isLaptop()) { if (e.toolbar.parentElement !== e.workspace) e.workspace.prepend(e.toolbar); }
    else if (e.toolbar.parentElement !== e.el.querySelector('.center')) e.el.querySelector('.center').prepend(e.toolbar);
    if (isTablet()) {
      this.tSideBody.append(this.layersPanel.el, e.props.el);
      this.showSideTab(this.sideTab || 'layers');
      e.closePanels();
    } else if (isLaptop()) {
      this.dockProps.append(e.props.el);
      this.dockLayers.append(this.layersPanel.el);
      this.showDock(this.dockTab || 'props');
    } else if (e.props.el.parentElement !== e.workspace) {
      e.workspace.append(e.props.el);
      e.props.el.hidden = false;
    }
    e.props.render();
    this.renderTabletTools(); this.updateOptions(); this.updateStatus(); this.renderHistory();
    requestAnimationFrame(() => e.stage.resize());
  }

  /** قائمة الزر الأيمن على المفتاح في الخط الزمني: نسخ ولصق وحذف ومنحنى السرعة */
  bindContext() {
    const e = this.editor, ed = this.ed;
    e.timeline.el.addEventListener('contextmenu', (ev) => {
      const k = ev.target.closest('.key');
      if (!k) return;
      ev.preventDefault();
      menu(k, [
        { icon: 'copy', label: 'نسخ مفاتيح الطبقة', testid: 'km-copy', onClick: () => copyKeys(ed) },
        { icon: 'import', label: 'لصق عند المؤشر', testid: 'km-paste', onClick: () => pasteKeys(ed) },
        { icon: 'path', label: 'منحنى السرعة…', testid: 'km-curve', onClick: () => this.showKeySection() },
        '-',
        { icon: 'trash', label: 'حذف المفتاح', danger: true, testid: 'km-delete', onClick: () => e.props.deleteSelectedKey() }
      ]);
    });
  }
  showKeySection() {
    const e = this.editor;
    if (e.mobile) e.mobile.panelFilter = null;
    if (isLaptop()) this.showDock('props');
    else if (isTablet()) { this.toggleSide(false); this.showSideTab('props'); }
    else e.togglePanel('props');
    e.props.render();
    requestAnimationFrame(() => e.props.el.querySelector('.key-sec')?.scrollIntoView({ block: 'start' }));
  }

  /** قلم S Pen: الزر الجانبي يحرّك المعاينة مؤقتًا، وبعد استخدام القلم يُتجاهل لمس راحة اليد أثناء الرسم */
  bindPen() {
    const e = this.editor, ed = this.ed, el = e.stage.el;
    el.addEventListener('pointerdown', (ev) => {
      if (ev.pointerType === 'pen') {
        this.penAt = Date.now();
        document.documentElement.classList.add('pen-used');
        if ((ev.buttons & 2) || (ev.buttons & 32)) { this.penTool = ed.tool; ed.tool = 'hand'; ed.emit('tool'); }
      } else if (ev.pointerType === 'touch' && ed.tool === 'draw' && this.penAt && Date.now() - this.penAt < 10 * 60e3 && !e.stage.pointers?.size) {
        ev.stopImmediatePropagation(); ev.preventDefault();
        if (!this.palmTold) { this.palmTold = true; toast('الرسم بالقلم: لمس اليد مُتجاهَل. استخدم إصبعين للتكبير.'); }
      }
    }, true);
    const back = () => { if (this.penTool != null) { ed.tool = this.penTool; this.penTool = null; ed.emit('tool'); } };
    el.addEventListener('pointerup', (ev) => { if (ev.pointerType === 'pen') setTimeout(back, 0); }, true);
    el.addEventListener('pointercancel', (ev) => { if (ev.pointerType === 'pen') setTimeout(back, 0); }, true);
  }

  // ===================== التابلت =====================
  buildTablet() {
    const e = this.editor, ed = this.ed;
    this.tTabs = h('nav.t-tabs', { role: 'tablist', 'data-testid': 't-tabs' });
    e.el.querySelector('.topbar .grow')?.replaceWith(this.tTabs, h('span.grow.t-grow'));
    this.tTools = h('div.t-tools', { role: 'toolbar', 'aria-label': 'أدوات التبويب', 'data-testid': 't-tools' });
    this.tSideTabs = h('div.seg.t-side-tabs', { role: 'tablist' });
    this.tSideBody = h('div.t-side-body');
    this.tSide = h('aside.t-side', { 'data-testid': 't-side' },
      h('div.t-side-head', this.tSideTabs, btn('chevronDown', 'طي اللوحة', () => this.toggleSide(), { iconOnly: true, cls: 't-collapse', testid: 't-collapse', title: 'طي أو فتح لوحة الطبقات والخصائص' })),
      this.tSideBody);
    this.tSideOpen = btn('layers', 'الطبقات والخصائص', () => this.toggleSide(false), { iconOnly: true, cls: 't-side-open', testid: 't-side-open' });
    e.workspace.prepend(this.tTools);
    e.workspace.append(this.tSide);
    // شريحتان جانبيتان: الحجم والشفافية للطبقة المختارة
    const layerVal = (k) => () => (ed.layer ? (k === 'opacity' ? e.ed.layer && evalVal(ed, k) : evalVal(ed, k)) : null);
    const setVal = (k) => (v) => { if (ed.layer) { ed.setProp(ed.layer, k, v); ed.live(); } };
    this.sliders = [
      vSlider({ label: 'الحجم', min: 0.05, max: 4, get: layerVal('scale'), set: setVal('scale'), done: () => ed.commit(), testid: 'vs-scale' }),
      vSlider({ label: 'الشفافية', min: 0, max: 1, get: layerVal('opacity'), set: setVal('opacity'), done: () => ed.commit(), testid: 'vs-opacity' })
    ];
    this.tSliders = h('div.t-sliders', this.sliders.map((s) => s.el));
    e.stage.el.append(this.tSliders, this.tSideOpen);
    this.buildTabletTabs();
    this.sliders.forEach((s) => s.draw());
  }

  buildTabletTabs() {
    clear(this.tTabs);
    for (const t of TABS) {
      const b = h('button.t-tab', { type: 'button', role: 'tab', 'aria-selected': String(this.tab === t.id), 'data-testid': 'ttab-' + t.id, title: t.label, onclick: () => { this.tab = t.id; this.buildTabletTabs(); this.renderTabletTools(); } });
      b.innerHTML = icon(t.icon, 18) + `<span>${t.label}</span>`;
      this.tTabs.append(b);
    }
  }

  renderTabletTools() {
    if (!this.tTools) return;
    clear(this.tTools);
    const sh = this.editor.mobile;
    if (!sh) return;
    for (const t of sh.toolsFor(this.tab)) {
      const b = h('button.t-tool', { type: 'button', title: t.label, 'aria-label': t.label, 'data-testid': 'tt-' + t.id, onclick: () => this.runTool(t) });
      b.innerHTML = icon(t.icon, 20) + `<span>${t.label}</span>`;
      if ((typeof t.isActive === 'function' ? t.isActive(sh) : t.active) || (t.iso && sh.panelFilter?.label === t.label)) b.classList.add('active');
      this.tTools.append(b);
    }
  }

  /** على التابلت: الأداة ذات الإعدادات تفتح لوحة الخصائص مفلترة على أقسامها */
  runTool(t) {
    const sh = this.editor.mobile, ed = this.ed;
    if (!t.iso) { t.run(sh); this.renderTabletTools(); return; }
    if ((t.iso.layer === undefined || t.iso.layer === true) && !ed.layer) return toast('اختر طبقة أولًا من لوحة الطبقات');
    if (t.iso.layer === false) ed.select(null);
    sh.panelFilter = { secs: t.iso.secs, label: t.label, open: t.iso.open };
    this.toggleSide(false);
    this.showSideTab('props', true);
    this.editor.props.render();
    this.renderTabletTools();
  }

  /** يعرض أقسام أداة في لوحة الخصائص (اللابتوب: في المرسى، التابلت: في اللوحة الجانبية) */
  focusSecs(t, scrollTo) {
    const sh = this.editor.mobile, ed = this.ed;
    if (isTablet()) this.runTool(t);
    else if (isLaptop()) {
      if ((t.iso.layer === undefined || t.iso.layer === true) && !ed.layer) return toast('اختر طبقة أولًا من لوحة الطبقات');
      if (t.iso.layer === false) ed.select(null);
      if (sh) sh.panelFilter = { secs: t.iso.secs, label: t.label, open: t.iso.open };
      this.showDock('props');
      this.editor.props.render();
    } else if (sh) return sh.enterIso(t);
    if (scrollTo) requestAnimationFrame(() => this.editor.props.el.querySelector(`[data-testid="${scrollTo}"]`)?.scrollIntoView({ block: 'nearest' }));
  }

  showSideTab(which, keepFilter) {
    if (!keepFilter && which === 'props' && this.editor.mobile?.panelFilter) { this.editor.mobile.panelFilter = null; this.editor.props.render(); this.renderTabletTools?.(); }
    this.sideTab = which;
    clear(this.tSideTabs);
    for (const [id, l] of [['layers', 'الطبقات'], ['props', 'الخصائص']]) this.tSideTabs.append(h('button', { type: 'button', 'aria-pressed': which === id, 'data-testid': 'tside-' + id, onclick: () => this.showSideTab(id) }, l));
    this.layersPanel.el.hidden = which !== 'layers';
    this.editor.props.el.hidden = which !== 'props';
  }
  toggleSide(force) {
    const c = force ?? !this.tSide.classList.contains('collapsed');
    this.tSide.classList.toggle('collapsed', c);
    this.editor.workspace.classList.toggle('t-side-collapsed', c);
    requestAnimationFrame(() => this.editor.stage.resize());
  }

  // ===================== اللابتوب =====================
  buildLaptop() {
    const e = this.editor, ed = this.ed;
    const M = (label, items) => h('button.l-menu', { type: 'button', 'data-testid': 'menu-' + label, onclick: (ev) => menu(ev.currentTarget, items()) }, label);
    const A = (id) => { const a = ACTIONS.find((x) => x.id === id); return { label: a.label + (keymap()[id] ? '   ' + keymap()[id] : ''), icon: a.icon, testid: 'ma-' + id, onClick: () => runAction(e, id) }; };
    this.menubar = h('nav.l-menubar', { 'data-testid': 'l-menubar' },
      h('img.l-logo', { src: './icons/icon-192.png', alt: '' }),
      M('ملف', () => [A('new'), A('open'), A('save'), A('saveas'), '-', A('import'), A('importMine'), A('export'), A('send'), '-', A('home')]),
      M('تحرير', () => [A('undo'), A('redo'), '-', A('duplicate'), A('delete'), '-', A('copyKeys'), A('pasteKeys'), A('reverseKeys'), '-', A('shortcuts'), A('settings')]),
      M('طبقة', () => [A('library'), A('addText'), A('forward'), A('back'), A('hide'), A('lock')]),
      M('حركة', () => [A('addAnim'), A('animPane'), A('addKey'), A('autoKey'), A('beat'), '-', A('newFrame'), A('tween'), A('onion')]),
      M('عرض', () => [A('zoomIn'), A('zoomOut'), A('fit'), A('zoom100'), '-', A('timeline'), A('theme')]),
      M('مساعدة', () => [A('guide'), A('modesGuide'), A('shortcuts')]));
    this.ptabs = h('div.l-ptabs', { 'data-testid': 'l-ptabs' });
    this.options = h('div.l-options', { 'data-testid': 'l-options' });
    e.el.prepend(this.menubar);
    e.el.querySelector('.topbar').after(this.options);
    e.el.querySelector('.center').prepend(this.ptabs);
    // المرسى: المتصفح ثم مجموعة الخصائص/الطبقات/السجل
    this.navCanvas = h('canvas.l-nav-canvas', { width: 260, height: 150, 'data-testid': 'navigator' });
    this.navCanvas.addEventListener('pointerdown', (ev) => this.navJump(ev));
    this.navCanvas.addEventListener('pointermove', (ev) => { if (ev.buttons) this.navJump(ev); });
    this.dockTabs = h('div.seg.l-dock-tabs');
    this.dockProps = h('div.l-dock-pane');
    this.dockLayers = h('div.l-dock-pane');
    this.history = h('div.l-dock-pane.l-history', { 'data-testid': 'history-panel' });
    this.dock = h('aside.l-dock', { 'data-testid': 'l-dock' },
      h('section.l-navigator', h('h2', 'المتصفح'), this.navCanvas),
      this.dockTabs, this.dockProps, this.dockLayers, this.history);
    e.workspace.append(this.dock);
    this.status = h('footer.l-status', { 'data-testid': 'l-status' });
    e.el.append(this.status);
    this.renderPtabs();
    // قائمة الزر الأيمن على المشهد
    e.stage.canvas.addEventListener('contextmenu', (ev) => {
      ev.preventDefault();
      const pt = e.stage.toProject(ev);
      const hit = e.stage.hitTest(pt.x, pt.y);
      if (hit) ed.select(hit.id);
      const anchor = h('span', { style: { position: 'fixed', left: ev.clientX + 'px', top: ev.clientY + 'px', width: '1px', height: '1px' } });
      document.body.append(anchor);
      menu(anchor, hit ? [A('duplicate'), A('forward'), A('back'), A('hide'), A('lock'), '-', A('addAnim'), A('addKey'), A('copyKeys'), A('pasteKeys'), '-', A('delete')] : [A('library'), A('paste'), A('fit')].filter((x) => x.label));
      setTimeout(() => anchor.remove(), 0);
    });
  }

  showDock(which) {
    this.dockTab = which;
    clear(this.dockTabs);
    for (const [id, l] of [['props', 'الخصائص'], ['layers', 'الطبقات'], ['history', 'السجل']]) this.dockTabs.append(h('button', { type: 'button', 'aria-pressed': which === id, 'data-testid': 'dock-' + id, onclick: () => this.showDock(id) }, l));
    this.dockProps.hidden = which !== 'props';
    this.dockLayers.hidden = which !== 'layers';
    this.history.hidden = which !== 'history';
    this.editor.props.el.hidden = false;
    this.layersPanel.el.hidden = false;
    if (which === 'history') this.renderHistory();
  }

  updateOptions() {
    if (!this.options) return;
    const ed = this.ed;
    const t = [{ id: 'select', label: 'تحديد وتحريك', help: 'انقر عنصرًا لتحديده واسحبه لتحريكه. المقابض للحجم والدوران. زر الفأرة الأيمن لقائمة العنصر.' }, { id: 'hand', label: 'تحريك المعاينة', help: 'اسحب لتحريك المعاينة. عجلة الفأرة مع Ctrl للتكبير.' }, ...toolbarTools].find((x) => x.id === ed.tool) || {};
    clear(this.options);
    const st = this.editor.stage;
    this.options.append(h('strong', t.label || ''), h('span.l-help', t.help || ''), h('span.grow'),
      btn('zoomOut', 'تصغير', () => runAction(this.editor, 'zoomOut'), { iconOnly: true, testid: 'opt-zoomout' }),
      h('output.l-zoom', { 'data-testid': 'zoom-pct' }, Math.round(zoomPct(st)) + '%'),
      btn('zoomIn', 'تكبير', () => runAction(this.editor, 'zoomIn'), { iconOnly: true, testid: 'opt-zoomin' }),
      btn('fit', 'ملاءمة', () => runAction(this.editor, 'fit'), { iconOnly: true, testid: 'opt-fit' }),
      h('button.l-100', { type: 'button', onclick: () => runAction(this.editor, 'zoom100'), 'data-testid': 'opt-100' }, '100%'),
      btn('keyboard', 'اختصارات لوحة المفاتيح', () => openShortcuts(), { iconOnly: true, testid: 'opt-shortcuts' }));
  }

  updateStatus() {
    if (!this.status || !isLaptop()) return;
    const ed = this.ed, p = ed.project, st = this.editor.stage;
    const fi = ed.frameIndex;
    const parts = [
      `${p.width}×${p.height}`, `${p.fps} إطارًا/ث`,
      `الزمن ${ed.time.toFixed(2)} / ${p.duration.toFixed(2)} ث`,
      fi >= 0 ? `الإطار ${fi + 1} من ${p.frameList.length}` : null,
      `${p.layers.length} طبقة`,
      ed.layer ? `المختار: ${ed.layer.name}` : 'لا اختيار',
      `التكبير ${Math.round(zoomPct(st))}%`,
      { presets: 'وضع: حركات جاهزة', frames: 'وضع: إطارات وطبقات', keys: 'وضع: خط زمني ومفاتيح' }[p.mode] || ''
    ].filter(Boolean);
    this.status.textContent = parts.join('  ·  ');
    const z = this.options?.querySelector('.l-zoom'); if (z) z.textContent = Math.round(zoomPct(st)) + '%';
  }

  renderHistory() {
    if (!this.history || this.history.hidden || !isLaptop()) return;
    const hs = this.ed.history;
    clear(this.history);
    const n = hs.undoStack.length, m = hs.redoStack.length;
    const go = (target) => { let cur = n; while (cur > target && this.ed.history.canUndo()) { this.ed.undo(); cur--; } while (cur < target && this.ed.history.canRedo()) { this.ed.redo(); cur++; } };
    const rows = [];
    rows.push(h('button.l-hrow' + (n === 0 ? '.on' : ''), { type: 'button', onclick: () => go(0) }, 'فتح المشروع'));
    for (let i = 1; i <= n + m; i++) rows.push(h('button.l-hrow' + (i === n ? '.on' : '') + (i > n ? '.future' : ''), { type: 'button', 'data-testid': 'hrow', onclick: () => go(i) }, `خطوة ${i}`));
    this.history.append(h('p.muted', 'انقر خطوة للرجوع إليها.'), ...rows.slice(-200));
    this.history.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  }

  drawNavigator() {
    const c = this.navCanvas, g = c.getContext('2d');
    const p = this.ed.project, st = this.editor.stage;
    const k = Math.min(c.width / p.width, c.height / p.height);
    const w = p.width * k, hh = p.height * k, ox = (c.width - w) / 2, oy = (c.height - hh) / 2;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = '#0d0d0d'; g.fillRect(0, 0, c.width, c.height);
    try { renderFrame(g, p, this.ed.time, { cache: this.ed.cache, viewMatrix: [k, 0, 0, k, ox, oy], outW: c.width, outH: c.height }); } catch {}
    // مستطيل الجزء الظاهر في المعاينة
    const v = st.view, W = st.canvas.width, H = st.canvas.height;
    const x0 = (0 - v[4]) / v[0], y0 = (0 - v[5]) / v[3], x1 = (W - v[4]) / v[0], y1 = (H - v[5]) / v[3];
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.strokeStyle = '#C98BD9'; g.lineWidth = 2;
    g.strokeRect(ox + x0 * k, oy + y0 * k, (x1 - x0) * k, (y1 - y0) * k);
    this.navK = { k, ox, oy };
  }
  navJump(ev) {
    const r = this.navCanvas.getBoundingClientRect(), { k, ox, oy } = this.navK || {};
    if (!k) return;
    const px = ((ev.clientX - r.left) * this.navCanvas.width / r.width - ox) / k, py = ((ev.clientY - r.top) * this.navCanvas.height / r.height - oy) / k;
    const st = this.editor.stage, p = this.ed.project;
    // اجعل النقطة في وسط المعاينة
    const v = st.view;
    st.pan[0] += ((st.canvas.width / 2) - (v[0] * px + v[4])) / st.dpr;
    st.pan[1] += ((st.canvas.height / 2) - (v[3] * py + v[5])) / st.dpr;
    st.invalidate(); this.navDirty = true; this.updateStatus();
    if (p) this.updateOptions();
  }

  renderPtabs() {
    clear(this.ptabs);
    const open = recentTabs(this.ed.project);
    for (const t of open) {
      const on = t.id === this.ed.project.id;
      const b = h('div.l-ptab' + (on ? '.on' : ''), { title: t.name },
        h('button.l-ptab-name', { type: 'button', onclick: async () => { if (on) return; await this.ed.saveNow(); const p = await loadProject(t.id).catch(() => null); if (!p) { closeTab(t.id); this.renderPtabs(); return toast('تعذر فتح المشروع'); } this.editor.destroy(); nav.open?.(p); } }, t.name),
        h('button.l-ptab-x', { type: 'button', 'aria-label': 'إغلاق التبويب', html: icon('close', 12), onclick: async () => { closeTab(t.id); if (on) { await this.ed.saveNow(); this.editor.destroy(); this.editor.onExit(); } else this.renderPtabs(); } }));
      this.ptabs.append(b);
    }
    this.ptabs.append(btn('plus', 'مشروع جديد', () => runAction(this.editor, 'new'), { iconOnly: true, cls: 'l-ptab-add' }));
  }
}

// تبويبات المشاريع المفتوحة في هذه الجلسة
function recentTabs(p) {
  let list = [];
  try { list = JSON.parse(sessionStorage.getItem('haraka-tabs') || '[]'); } catch {}
  list = list.filter((x) => x.id !== p.id);
  list.push({ id: p.id, name: p.name });
  list = list.slice(-8);
  try { sessionStorage.setItem('haraka-tabs', JSON.stringify(list)); } catch {}
  return list;
}
function closeTab(id) {
  try { const list = JSON.parse(sessionStorage.getItem('haraka-tabs') || '[]').filter((x) => x.id !== id); sessionStorage.setItem('haraka-tabs', JSON.stringify(list)); } catch {}
}

function zoomPct(st) { try { st.computeView(); } catch {} const k = st.view?.[0] || 1; return k / (st.dpr || 1) * 100; }

import { evalLayer } from '../core/project.js';
function evalVal(ed, k) { return ed.layer ? evalLayer(ed.layer, ed.time)[k] : null; }

editorPlugins.push((editor) => { editor.shells = new Shells(editor); });
export { openExportDialog, modal, isTablet };
