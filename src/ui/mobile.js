// واجهة الجوال كما في فيفافيديو: التبويبات أسفل، فوقها شريط الطبقات، فوقه الأدوات، وصفحة العزل بـ ✓ و✕
import { h, btn, clear, toast, menu, confirmBox, pickFiles } from './dom.js';
import { icon } from './icons.js';
import { editorPlugins, toolbarTools } from './editor.js';
import { stageTools } from './stage.js';
import { libraryCreators } from './library.js';
import { openExportDialog } from './exportDialog.js';
import { downloadBlob } from '../export/frames.js';
import { exportProjectFile, importProjectFile } from '../storage/package.js';
import { renderFrame } from '../core/renderer.js';
import { getAsset } from '../core/project.js';
import { isMobile, onUiChange } from './uimode.js';
import { nav } from './nav.js';
import { openImportMine } from './mine.js';
import { openToolsGuide } from './guide.js';

export const TABS = [
  { id: 'home', icon: 'home', label: 'الرئيسية' },
  { id: 'elements', icon: 'grid', label: 'عناصر' },
  { id: 'presets', icon: 'star', label: 'حركات جاهزة' },
  { id: 'frames', icon: 'film', label: 'إطارات' },
  { id: 'keys', icon: 'diamond', label: 'مفاتيح' },
  { id: 'adjust', icon: 'palette', label: 'ضبط ومؤثرات' },
  { id: 'scene', icon: 'camera', label: 'مشهد' }
];
/** أدوات إضافية تسجلها المراحل اللاحقة لكل تبويب: {tab, id, icon, label, run(shell) | iso:{secs,layer}} */
export const tabTools = [];
/** لوحات تظهر فوق الأدوات في تبويب معين (مثل شريط الإطارات): {tab, el(shell) => Element} */
export const tabPanels = [];

// أداة اليد: تحريك المعاينة فقط
stageTools.hand = {
  down(e, pt, st) { st.drag = { kind: 'pan', sx0: e.clientX, sy0: e.clientY, pan0: [...st.pan] }; },
  move(e, pt, st) { const d = st.drag; if (d?.kind === 'pan') { st.pan = [d.pan0[0] + (e.clientX - d.sx0), d.pan0[1] + (e.clientY - d.sy0)]; st.invalidate(); } },
  up(e, pt, st) { st.drag = null; }
};

function safeName(s) { return (s || 'haraka').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'haraka'; }

class MobileShell {
  constructor(editor) {
    this.editor = editor;
    this.ed = editor.ed;
    const ed = this.ed;
    this.tab = { presets: 'presets', frames: 'frames', keys: 'keys' }[ed.project.mode] || 'elements';
    this.tools = h('div.m-tools', { role: 'toolbar', 'aria-label': 'أدوات التبويب', 'data-testid': 'm-tools' });
    this.hint = h('div.m-hint', { hidden: true });
    this.layers = h('div.m-layers', { 'data-testid': 'm-layers', 'aria-label': 'الطبقات' });
    this.tabs = h('nav.m-tabs', { role: 'tablist', 'data-testid': 'm-tabs' });
    this.panel = h('div.m-panel');
    this.shell = h('div.m-shell', this.hint, this.panel, this.tools, this.layers, this.tabs);
    editor.el.append(this.shell);
    this.buildTabs();
    this.renderTools();
    this.renderLayers();
    this.setupDrag();
    this.buildIso();
    ed.on('change', () => this.scheduleLayers());
    ed.on('select', () => this.renderLayers());
    ed.on('tool', () => this.renderTools());
    ed.on('history', () => this.updateIsoUndo());
    // الصوت يظهر على الخط الزمني: افتحه ليرى المستخدم الموجة وعلامات الإيقاع
    ed.on('asset-added', (a) => { if (a?.type === 'audio' && isMobile()) { editor.timeline.toggleCollapse(false); this.renderTools(); } });
    ed.on('destroy', () => { window.removeEventListener('popstate', this.onPop); this.offUi?.(); });
    this.offUi = onUiChange(() => { if (!isMobile() && this.iso) this.exitIso(true); this.syncBar(); if (isMobile()) editor.timeline.toggleCollapse(true); editor.stage.invalidate?.(); });
    // ملء الشاشة عند فتح مشروع على الجوال (يحتاج لمسة من المستخدم، فيُطلب مع أول لمسة إن تعذر)
    this.syncBar();
    if (isMobile()) { this.requestFullscreen(); editor.timeline.toggleCollapse(true); }
  }

  /** شريط التابلت القديم لا يلزم على الجوال (الطبقات والتبويبات تحل محله) */
  syncBar() {
    const bar = this.editor.mobileBar;
    if (isMobile()) bar.remove();
    else if (!bar.isConnected) this.editor.trialBar.after(bar);
  }

  requestFullscreen() {
    const go = () => { if (!document.fullscreenElement && isMobile()) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); };
    if (navigator.userActivation?.isActive) go();
    else this.editor.el.addEventListener('pointerup', go, { once: true });
  }

  buildTabs() {
    clear(this.tabs);
    for (const t of TABS) {
      const b = h('button.m-tab', { type: 'button', role: 'tab', 'aria-selected': String(this.tab === t.id), title: t.label, 'data-testid': 'tab-' + t.id,
        onclick: () => { this.tab = t.id; this.buildTabs(); this.renderTools(); } });
      b.innerHTML = icon(t.icon, 20) + `<span>${t.label}</span>`;
      this.tabs.append(b);
    }
  }

  toolsFor(tab) {
    const ed = this.ed, editor = this.editor;
    const lib = editor.library;
    const stageTool = (id) => {
      const t = toolbarTools.find((x) => x.id === id);
      return t && { id, icon: t.icon, label: t.short || t.label, active: ed.tool === id, run: () => { ed.tool = ed.tool === id ? 'select' : id; ed.emit('tool'); editor.stage.invalidate(); } };
    };
    const list = {
      home: [
        { id: 'new', icon: 'plus', label: 'جديد', run: async () => { await ed.saveNow(); editor.destroy(); editor.onExit(); nav.newProject?.(); } },
        { id: 'open', icon: 'folder', label: 'فتح', run: () => this.openFile() },
        { id: 'save', icon: 'save', label: 'حفظ', run: async () => { await ed.saveNow(); toast('حُفظ المشروع على هذا الجهاز'); } },
        { id: 'saveas', icon: 'download', label: 'حفظ باسم', run: () => this.saveAs() },
        { id: 'import', icon: 'import', label: 'استيراد', run: () => lib.importFiles() },
        { id: 'export', icon: 'export', label: 'تصدير', run: () => { editor.stop(); openExportDialog(ed); } },
        { id: 'send', icon: 'send', label: 'إرسال إلى برامجي', run: () => { editor.stop(); openExportDialog(ed); toast('صدّر ثم اضغط «أرسل إلى برنامج الفيديو»'); } },
        { id: 'importMine', icon: 'inbox', label: 'استيراد من برامجي', run: () => openImportMine(editor) },
        { id: 'guide', icon: 'help', label: 'دليل الأدوات', run: () => openToolsGuide() },
        { id: 'quit', icon: 'power', label: 'خروج', run: async () => { await ed.saveNow(); editor.destroy(); editor.onExit(); } }
      ],
      elements: [
        { id: 'library', icon: 'library', label: 'المكتبة', run: () => editor.togglePanel('library') },
        { id: 'import', icon: 'import', label: 'استيراد', run: () => lib.importFiles() },
        ...libraryCreators.map((c) => ({ id: c.testid || c.label, icon: c.icon, label: c.label, run: () => c.create(ed) }))
      ],
      presets: [
        { id: 'mymotion', icon: 'heart', label: 'حركاتي', iso: { secs: ['mymotion'] } }
      ],
      frames: [
        stageTool('draw'),
        { id: 'drawsec', icon: 'onion', label: 'إعدادات الرسم', iso: { secs: ['draw'] } }
      ],
      keys: [
        { id: 'addkey', icon: 'key', label: 'مفتاح', run: () => { const l = ed.layer; if (!l) return toast('اختر طبقة أولًا'); ed.keyAll(l); ed.commit(); toast('أُضيف مفتاح عند ' + ed.time.toFixed(2) + ' ث'); } },
        { id: 'transform', icon: 'sliders', label: 'الحركة والشكل', iso: { secs: ['transform', 'key'] } },
        { id: 'autokey', icon: 'record', label: 'تسجيل تلقائي', active: !!ed.autoKey, run: () => { editor.toggleAutoKey(); this.renderTools(); } },
        stageTool('perform'),
        { id: 'timeline', icon: 'timeline', label: 'الخط الزمني', active: !editor.timeline.el.classList.contains('collapsed'), run: () => { editor.timeline.toggleCollapse(); this.renderTools(); } },
        { id: 'presets', icon: 'wand', label: 'حركات بالمفاتيح', iso: { secs: ['presets'] } },
        stageTool('path'), { id: 'pathsec', icon: 'path', label: 'إعدادات المسار', iso: { secs: ['path'] } },
        { id: 'parent', icon: 'link', label: 'ربط بأب', iso: { secs: ['parent'] } },
        { id: 'textfx', icon: 'font', label: 'تحريك النص', iso: { secs: ['textfx'] } },
        stageTool('cine'), { id: 'cinesec', icon: 'video', label: 'الصورة الحية', iso: { secs: ['cine'] } },
        stageTool('puppet'), { id: 'puppetsec', icon: 'pin', label: 'الدمية', iso: { secs: ['puppet'] } }
      ],
      adjust: [
        { id: 'adjust', icon: 'sliders', label: 'ضبط الصورة', iso: { secs: ['adjust'] } },
        { id: 'effects', icon: 'sparkle', label: 'مؤثرات الطبقة', iso: { secs: ['effects'] } },
        { id: 'blend', icon: 'layers', label: 'خيارات المزج', iso: { secs: ['blend'] } },
        { id: 'look', icon: 'palette', label: 'الضبابية واللون', iso: { secs: ['transform'], open: true } },
        { id: 'fx', icon: 'wand', label: 'الجزيئات والضوء', iso: { secs: ['fxasset'] } },
        { id: 'depth', icon: 'layers', label: 'العمق', iso: { secs: ['depth'] } }
      ],
      scene: [
        { id: 'scene', icon: 'settings', label: 'المشهد', iso: { secs: ['scene'], layer: false } },
        { id: 'camera', icon: 'camera', label: 'الكاميرا', iso: { secs: ['camera'], layer: false } },
        { id: 'audio', icon: 'audio', label: 'الصوت والإيقاع', iso: { secs: ['audio'], layer: false } }
      ]
    }[tab] || [];
    return [...tabTools.filter((t) => t.tab === tab && (!t.when || t.when(this))), ...list].filter(Boolean);
  }

  renderTools() {
    clear(this.tools);
    clear(this.panel);
    if (isMobile()) for (const p of tabPanels) if (p.tab === this.tab) { const el = p.el(this); if (el) this.panel.append(el); }
    for (const t of this.toolsFor(this.tab)) {
      const b = h('button.m-tool', { type: 'button', title: t.label, 'aria-label': t.label, 'data-testid': 'mt-' + t.id,
        onclick: () => (t.iso ? this.enterIso(t) : t.run(this)) });
      b.innerHTML = icon(t.icon, 20) + `<span>${t.label}</span>`;
      if (typeof t.isActive === 'function' ? t.isActive(this) : t.active) { b.classList.add('active'); b.setAttribute('aria-pressed', 'true'); }
      this.tools.append(b);
    }
    const help = toolbarTools.find((t) => t.id === this.ed.tool)?.help;
    this.hint.hidden = !help;
    this.hint.textContent = help || '';
  }

  async openFile() {
    const [f] = await pickFiles('.haraka,.zip,application/zip', false);
    if (!f) return;
    try {
      const p = await importProjectFile(f);
      await this.ed.saveNow();
      this.editor.destroy();
      nav.open?.(p);
    } catch (e) { toast(e.message || 'تعذر فتح الملف', 'error'); }
  }

  async saveAs() {
    toast('جارٍ تجهيز ملف المشروع…');
    const blob = await exportProjectFile(this.ed.project);
    downloadBlob(blob, safeName(this.ed.project.name) + '.haraka');
  }

  // ===== شريط الطبقات =====
  scheduleLayers() { clearTimeout(this.lt); this.lt = setTimeout(() => this.renderLayers(), 120); }

  renderLayers() {
    const ed = this.ed, editor = this.editor;
    clear(this.layers);
    this.layers.append(
      btn('plus', 'إضافة', () => editor.togglePanel('library'), { iconOnly: true, cls: 'm-add', testid: 'm-library', title: 'إضافة عنصر من المكتبة' }),
      btn('sliders', 'الخصائص', () => editor.togglePanel('props'), { iconOnly: true, cls: 'm-add', testid: 'm-props', title: 'خصائص الطبقة المختارة أو المشهد' })
    );
    const p = ed.project;
    const layers = p.layers.filter((l) => !l.isCamera).slice().reverse(); // الأعلى أولًا
    if (!layers.length) this.layers.append(h('span.m-empty', 'لا طبقات بعد: اضغط + لإضافة عنصر'));
    for (const l of layers) {
      const sel = ed.selectedLayerId === l.id;
      const c = h('canvas', { width: 44, height: 44 });
      const item = h('div.m-layer' + (sel ? '.sel' : '') + (l.visible ? '' : '.off'), { 'data-id': l.id, 'data-testid': 'm-layer', title: l.name, role: 'button', tabIndex: 0,
        onclick: (e) => { if (this.justDragged) return; if (e.target.closest('.m-layer-menu')) return; ed.select(sel ? null : l.id); } },
        c, l.locked ? h('span.m-lock', { html: icon('lock', 12) }) : '',
        sel ? h('button.m-layer-menu', { type: 'button', 'aria-label': 'قائمة الطبقة', 'data-testid': 'layer-menu', html: icon('dots', 16), onclick: (e) => this.layerMenu(e.currentTarget, l) }) : '');
      this.layers.append(item);
      this.thumb(c, l);
    }
    const s = this.layers.querySelector('.m-layer.sel');
    s?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  thumb(c, l) {
    const p = this.ed.project;
    const a = getAsset(p, l.assetId);
    const g = c.getContext('2d');
    g.fillStyle = '#2A2A2A'; g.fillRect(0, 0, 44, 44);
    try {
      const k = 44 / Math.max(p.width, p.height);
      const w = p.width * k, hh = p.height * k;
      const off = document.createElement('canvas'); off.width = Math.max(1, Math.round(w)); off.height = Math.max(1, Math.round(hh));
      renderFrame(off.getContext('2d'), { ...p, background: null, layers: [l] }, this.ed.time, { cache: this.ed.cache, transparent: true, preview: true });
      g.drawImage(off, (44 - w) / 2, (44 - hh) / 2);
    } catch { /* المصغرة اختيارية */ }
    if (!a) return;
  }

  layerMenu(anchor, l) {
    const ed = this.ed, props = this.editor.props;
    menu(anchor, [
      { icon: 'plus', label: 'إضافة', onClick: () => this.editor.togglePanel('library') },
      { icon: 'copy', label: 'تكرار', testid: 'lm-duplicate', onClick: () => props.duplicate(l) },
      { icon: l.visible ? 'eyeOff' : 'eye', label: l.visible ? 'إخفاء' : 'إظهار', testid: 'lm-visible', onClick: () => { l.visible = !l.visible; ed.commit(); } },
      { icon: 'lock', label: l.locked ? 'إلغاء القفل' : 'قفل', testid: 'lm-lock', onClick: () => { l.locked = !l.locked; ed.commit(); } },
      { icon: 'chevronUp', label: 'للأمام', testid: 'lm-forward', onClick: () => props.reorder(l, 1) },
      { icon: 'chevronDown', label: 'للخلف', testid: 'lm-back', onClick: () => props.reorder(l, -1) },
      '-',
      { icon: 'trash', label: 'حذف', danger: true, testid: 'lm-delete', onClick: () => props.remove(l) }
    ]);
  }

  /** سحب لإعادة الترتيب: ضغطة مطولة ثم سحب أفقي */
  setupDrag() {
    const strip = this.layers;
    let timer = null, drag = null;
    const cancel = () => { clearTimeout(timer); timer = null; };
    strip.addEventListener('pointerdown', (e) => {
      const item = e.target.closest('.m-layer');
      if (!item || e.target.closest('.m-layer-menu')) return;
      const x0 = e.clientX, y0 = e.clientY;
      cancel();
      timer = setTimeout(() => {
        drag = { id: item.dataset.id, item, x0 };
        item.classList.add('dragging');
        navigator.vibrate?.(15);
      }, 350);
      const mv = (ev) => {
        if (!drag) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) cancel(); return; }
        drag.item.style.transform = `translateX(${ev.clientX - drag.x0}px)`;
        const over = document.elementsFromPoint(ev.clientX, ev.clientY).find((el) => el.classList?.contains('m-layer') && el !== drag.item);
        for (const el of strip.querySelectorAll('.m-layer.target')) el.classList.remove('target');
        over?.classList.add('target');
        drag.over = over?.dataset.id || null;
      };
      const up = () => {
        cancel();
        window.removeEventListener('pointermove', mv);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (!drag) return;
        const d = drag; drag = null;
        this.justDragged = true; setTimeout(() => { this.justDragged = false; }, 50);
        if (d.over) this.moveLayer(d.id, d.over); else this.renderLayers();
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    // أثناء السحب لا يتمرر الشريط
    strip.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
    strip.addEventListener('contextmenu', (e) => { if (e.target.closest('.m-layer')) e.preventDefault(); });
  }

  /** ينقل الطبقة إلى مكان طبقة أخرى في الترتيب */
  moveLayer(id, targetId) {
    const arr = this.ed.project.layers;
    const i = arr.findIndex((l) => l.id === id), j = arr.findIndex((l) => l.id === targetId);
    if (i < 0 || j < 0 || i === j) return this.renderLayers();
    const [l] = arr.splice(i, 1);
    arr.splice(j, 0, l);
    this.ed.commit();
  }

  // ===== صفحة العزل =====
  buildIso() {
    const ed = this.ed, editor = this.editor;
    this.isoTitle = h('span.iso-title');
    this.isoUndo = btn('undo', 'تراجع', () => ed.undo(), { iconOnly: true, testid: 'iso-undo' });
    this.isoRedo = btn('redo', 'إعادة', () => ed.redo(), { iconOnly: true, testid: 'iso-redo' });
    const toolBtn = (id, ic, label) => btn(ic, label, () => { ed.tool = id; ed.emit('tool'); this.updateIsoTools(); }, { iconOnly: true, testid: 'iso-' + id, title: label });
    this.isoHand = toolBtn('hand', 'hand', 'تحريك المعاينة');
    this.isoSelect = toolBtn('select', 'select', 'تحديد وتحريك العنصر');
    this.isoBar = h('header.iso-bar', { 'data-testid': 'iso-bar' },
      btn('close', 'إلغاء', () => this.requestCancel(), { iconOnly: true, cls: 'cancel', testid: 'iso-cancel', title: 'تجاهل التغييرات والعودة' }),
      this.isoUndo, this.isoRedo,
      btn('zoomIn', 'تكبير', () => { const st = editor.stage; st.zoom = st.zoom >= 3.9 ? 1 : st.zoom * 2; if (st.zoom === 1) st.pan = [0, 0]; st.invalidate(); }, { iconOnly: true, testid: 'iso-zoom', title: 'تكبير المعاينة (اضغط مجددًا للتبديل)' }),
      this.isoHand, this.isoSelect,
      this.isoTitle,
      btn('check', 'اعتماد', () => this.exitIso(false), { iconOnly: true, cls: 'ok', testid: 'iso-ok', title: 'اعتماد والعودة' }));
    this.dim = h('input.slider', { type: 'range', min: 0, max: 100, step: 1, value: 30, 'aria-label': 'شفافية بقية المشهد', 'data-testid': 'iso-dim',
      oninput: () => { if (ed.isolate) { ed.isolate.alpha = this.dim.value / 100; editor.stage.invalidate(); } } });
    this.dimRow = h('label.iso-dim', h('span', 'بقية المشهد'), this.dim);
    this.isoSheet = h('div.iso-sheet', { 'data-testid': 'iso-sheet' }, this.dimRow);
    editor.el.prepend(this.isoBar);
    editor.el.append(this.isoSheet);
    this.onPop = () => {
      if (this.ignorePop) { this.ignorePop = false; return; }
      if (this.iso) { history.pushState({ iso: 1 }, ''); this.requestCancel(); } // زر الرجوع في أندرويد = ✕
    };
    window.addEventListener('popstate', this.onPop);
    // فلترة أقسام لوحة الخصائص أثناء العزل
    const props = editor.props;
    const origRender = props.render.bind(props);
    props.render = () => { origRender(); this.filterProps(); };
  }

  filterProps() {
    const body = this.editor.props.body;
    const f = this.iso || (!isMobile() && this.panelFilter) || null;
    body.querySelector('.pf-bar')?.remove();
    for (const el of body.children) {
      el.hidden = !!f && !(f.secs.includes(el.dataset.sec));
      if (f?.open && !el.hidden) for (const d of el.querySelectorAll('details.more')) d.open = true;
    }
    if (f) {
      const any = [...body.children].some((el) => !el.hidden);
      let empty = body.querySelector('.iso-empty');
      if (!any && !empty) body.append(h('p.muted.iso-empty', (this.iso?.needLayer ?? true) && this.iso ? 'هذه الأداة لا تناسب هذه الطبقة.' : 'لا إعدادات هنا لهذا الاختيار.'));
    }
    // على التابلت واللابتوب: شريط يبين الأداة المعروضة وزر «كل الخصائص»
    if (!this.iso && f) {
      body.prepend(h('div.pf-bar', { 'data-testid': 'pf-bar' }, h('strong', f.label || ''), h('span.grow'),
        btn('close', 'كل الخصائص', () => { this.panelFilter = null; this.editor.props.render(); this.editor.shells?.renderTabletTools(); }, { testid: 'pf-clear' })));
    }
  }

  enterIso(t) {
    const ed = this.ed, editor = this.editor;
    const needLayer = t.iso.layer === undefined || t.iso.layer === true;
    if (needLayer && !ed.layer) { toast('اختر طبقة أولًا من شريط الطبقات'); return; }
    if (ed.trial) ed.acceptTry();
    editor.closePanels();
    if (t.iso.layer === false) ed.select(null);
    this.iso = { ...t.iso, needLayer, label: t.label, snap: ed.history.current, tool0: ed.tool };
    this.isoTitle.textContent = t.label;
    ed.isolate = ed.layer ? { id: ed.layer.id, alpha: this.dim.value / 100 } : null;
    this.dimRow.hidden = !ed.isolate;
    this.isoSheet.append(editor.props.el);
    editor.el.classList.add('isolating');
    editor.props.render();
    this.updateIsoUndo(); this.updateIsoTools();
    history.pushState({ iso: 1 }, '');
    editor.stage.invalidate();
    requestAnimationFrame(() => editor.stage.resize?.());
  }

  async requestCancel() {
    if (!this.iso) return;
    const changed = this.ed.history.current !== this.iso.snap || this.ed.trial;
    if (changed && !(await confirmBox('إلغاء', 'تجاهل كل التغييرات والعودة؟', 'تجاهل'))) return;
    this.exitIso(true);
  }

  exitIso(discard) {
    const ed = this.ed, editor = this.editor;
    if (!this.iso) return;
    const iso = this.iso;
    if (discard) {
      if (ed.trial) ed.cancelTry();
      if (ed.history.current !== iso.snap) { ed.replaceProject(JSON.parse(iso.snap)); ed.commit(); }
    } else if (ed.trial) ed.acceptTry();
    this.iso = null;
    ed.isolate = null;
    ed.tool = iso.tool0 === 'hand' ? 'select' : iso.tool0;
    if (ed.tool === 'hand') ed.tool = 'select';
    ed.emit('tool');
    editor.workspace.append(editor.props.el);
    editor.el.classList.remove('isolating');
    editor.props.render();
    if (history.state?.iso) { this.ignorePop = true; history.back(); }
    editor.stage.invalidate();
    requestAnimationFrame(() => editor.stage.resize?.());
  }

  updateIsoUndo() {
    if (!this.isoUndo) return;
    this.isoUndo.disabled = !this.ed.history.canUndo() && !this.ed.trial;
    this.isoRedo.disabled = !this.ed.history.canRedo();
  }
  updateIsoTools() {
    this.isoHand.classList.toggle('active', this.ed.tool === 'hand');
    this.isoSelect.classList.toggle('active', this.ed.tool !== 'hand');
  }
}

editorPlugins.push((editor) => { editor.mobile = new MobileShell(editor); });
