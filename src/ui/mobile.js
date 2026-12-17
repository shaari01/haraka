// واجهة الجوال بنموذج «كلمة» (التصحيحات الموحدة والرسالة 4):
// شريط علوي: 🏠 يسارًا، و⬚ ⟲ 🔍 ↶ ↷ ▶ يمينًا. من الأسفل إلى الأعلى: التبويبات، ثم شريط الطبقات، ثم صف الأدوات، ثم المشهد.
// أيقونات فقط (20px) والاسم بكلمة واحدة عند الضغط المطوّل. صفحة العزل: صف أوامر الأداة وشريط رفيع واحد عند الحاجة.
import { h, btn, clear, toast, menu, confirmBox, pickFiles, modal } from './dom.js';
import { icon } from './icons.js';
import { editorPlugins, toolbarTools } from './editor.js';
import { stageTools } from './stage.js';
import { libraryCreators } from './library.js';
import { openExportDialog, exportFormats } from './exportDialog.js';
import { downloadBlob } from '../export/frames.js';
import { exportProjectFile, importProjectFile } from '../storage/package.js';
import { putBlob } from '../storage/db.js';
import { renderFrame, layerCorners, registerLayerRenderer } from '../core/renderer.js';
import { getAsset, evalLayer, createAsset, createLayer, PROPS, worldMatrix } from '../core/project.js';
import { findKeyIndex } from '../core/keyframes.js';
import { schedule } from '../core/pptanim.js';
import { uid } from '../core/math.js';
import { isMobile, onUiChange } from './uimode.js';
import { nav } from './nav.js';
import { openImportMine } from './mine.js';
import { upgradeColorInputs, hslPicker } from './hsl.js';
import { settingsDialog } from './home.js';
import { timeStrip, layerRange } from './timestrip.js';
import { addMenu } from './addmenu.js';
import { EFFECTS } from '../core/layerfx.js';
import { snapToFrame } from '../core/keyframes.js';

export const TABS = [
  { id: 'home', icon: 'home', label: 'الرئيسية', mobileHidden: true },
  { id: 'elements', icon: 'grid', label: 'عناصر' },
  { id: 'presets', icon: 'star', label: 'جاهزة' },
  { id: 'frames', icon: 'film', label: 'إطارات' },
  { id: 'keys', icon: 'diamond', label: 'مفاتيح' },
  { id: 'draw', icon: 'brush', label: 'رسم' },
  { id: 'shape', icon: 'cube', label: 'تحويل' },
  { id: 'magic', icon: 'morph', label: 'تحوّل' },
  { id: 'adjust', icon: 'sliders', label: 'ضبط' },
  { id: 'fx', icon: 'sparkle', label: 'مؤثرات' },
  { id: 'scene', icon: 'camera', label: 'مشهد' }
];
/**
 * أدوات تسجلها المراحل لكل تبويب: {tab, id, icon, label, run(shell) | iso:{secs,layer,tool} | cmds:[...]}
 * cmds: أوامر صفحة العزل: {icon, label, prop, min, max, step} شريط لخاصية، أو {icon, label, run(shell)} أمر فوري،
 *        أو {icon, label, color: prop} ثلاثة أشرطة HSL، أو {icon, label, secs: [...]} أقسام من الخصائص.
 */
export const tabTools = [];
/** لوحات تظهر فوق الأدوات في تبويب معين (مثل شريط الإطارات): {tab, el(shell) => Element, replacesLayers} */
export const tabPanels = [];
/** عناصر قائمة السياق (ضغطة مطوّلة على المشهد) لكل أداة: toolId -> (shell) => [{icon,label,run}] */
export const ctxItems = {};

const FX_ICON = { shadow: 'layers__outerShadow', innerShadow: 'mask', outerGlow: 'sun__outerGlow', innerGlow: 'sparkle__innerGlow', gradient: 'palette__gradient', texture: 'grid__pattern', bevel: 'cube__bevel', fill: 'bucket', stroke: 'pen' };
const FX_WORD = { shadow: 'ظل', innerShadow: 'باطن', outerGlow: 'توهج', innerGlow: 'إشعاع', gradient: 'تدرج', texture: 'نقش', bevel: 'شطف', fill: 'تعبئة', stroke: 'حد' };
const GESTURES_KEY = 'laqta-gestures';
export const gesturesOn = () => { try { return localStorage.getItem(GESTURES_KEY) !== 'off'; } catch { return true; } };
export const setGestures = (on) => { try { localStorage.setItem(GESTURES_KEY, on ? 'on' : 'off'); } catch {} };

// أداة اليد: تحريك المعاينة فقط (تبقى للتابلت واللابتوب)
stageTools.hand = {
  down(e, pt, st) { st.drag = { kind: 'pan', sx0: e.clientX, sy0: e.clientY, pan0: [...st.pan] }; },
  move(e, pt, st) { const d = st.drag; if (d?.kind === 'pan') { st.pan = [d.pan0[0] + (e.clientX - d.sx0), d.pan0[1] + (e.clientY - d.sy0)]; st.invalidate(); } },
  up(e, pt, st) { st.drag = null; }
};

// طبقة التجميع: لا ترسم شيئًا، وأبناؤها يتبعونها
registerLayerRenderer('group', () => {});

function safeName(s) { return (s || 'laqta').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'laqta'; }
let clipboard = null; // نسخ ولصق الطبقات

/** قائمة بأيقونة وكلمة لكل أمر، تظهر قرب الإصبع */
export function ctxMenu(x, y, items) {
  document.querySelector('.ctx-back')?.remove();
  const back = h('div.ctx-back', { 'data-testid': 'ctx-menu' });
  const box = h('div.ctx', { role: 'menu' });
  for (const it of items) {
    if (!it) continue;
    const b = h('button.ctx-item' + (it.danger ? '.danger' : ''), { type: 'button', role: 'menuitem', 'data-testid': 'ctx-' + (it.id || it.icon), disabled: !!it.disabled,
      onclick: () => { back.remove(); it.run(); } });
    b.innerHTML = icon(it.icon, 20) + `<span>${it.label}</span>`;
    box.append(b);
  }
  back.append(box);
  back.addEventListener('pointerdown', (e) => { if (e.target === back) back.remove(); });
  document.body.append(back);
  const bw = box.offsetWidth, bh = box.offsetHeight;
  box.style.left = Math.max(6, Math.min(innerWidth - bw - 6, x - bw / 2)) + 'px';
  box.style.top = Math.max(6, Math.min(innerHeight - bh - 6, y - bh - 18 > 6 ? y - bh - 18 : y + 18)) + 'px';
  return back;
}

/** تلميح صغير ↶ أو ↷ بعد الإيماءة */
function miniToast(sym) {
  document.querySelector('.mini-toast')?.remove();
  const t = h('div.mini-toast', { 'data-testid': 'mini-toast' }, sym);
  document.body.append(t);
  setTimeout(() => t.remove(), 700);
}

class MobileShell {
  constructor(editor) {
    this.editor = editor;
    this.ed = editor.ed;
    const ed = this.ed;
    this.tab = { presets: 'presets', frames: 'frames', keys: 'keys' }[ed.project.mode] || 'elements';
    this.multi = null; // التحديد المتعدد: Set من معرفات الطبقات
    this.tools = h('div.m-tools', { role: 'toolbar', 'aria-label': 'الأدوات', 'data-testid': 'm-tools' });
    this.layers = h('div.m-layers', { 'data-testid': 'm-layers', 'aria-label': 'الطبقات' });
    this.multiBar = h('div.m-multibar', { hidden: true, 'data-testid': 'multi-bar' });
    this.tabs = h('nav.m-tabs', { role: 'tablist', 'data-testid': 'm-tabs' });
    this.panel = h('div.m-panel');
    this.shell = h('div.m-shell', this.panel, this.tools, this.multiBar, this.layers, this.tabs);
    editor.el.append(this.shell);
    this.buildTop();
    this.buildTabs();
    this.renderTools();
    this.renderLayers();
    this.setupDrag();
    this.buildIso();
    this.setupStageGestures();
    ed.on('change', () => { this.scheduleLayers(); if (this.iso?.cmdTool) this.refreshCtl(); });
    ed.on('time', () => { if (this.iso?.cmdTool) this.refreshCtl(); });
    ed.on('select', () => { this.renderLayers(); if (this.tab === 'shape' || this.tab === 'magic') this.renderTools(); });
    ed.on('tool', () => { this.renderTools(); this.updateTop(); });
    ed.on('history', () => this.updateTop());
    ed.on('play', () => this.updateTop());
    // الصوت يظهر على الخط الزمني: افتحه ليرى المستخدم الموجة وعلامات الإيقاع
    ed.on('asset-added', (a) => { if (a?.type === 'audio' && isMobile()) { editor.timeline.toggleCollapse(false); this.renderTools(); } });
    ed.on('destroy', () => { window.removeEventListener('popstate', this.onPop); this.offUi?.(); });
    this.offUi = onUiChange(() => { if (!isMobile() && this.iso) this.exitIso(true); this.syncBar(); if (isMobile()) editor.timeline.toggleCollapse(true); editor.stage.invalidate?.(); });
    this.syncBar();
    if (isMobile()) { this.requestFullscreen(); editor.timeline.toggleCollapse(true); }
    // ألوان HSL بدل منتقي اللون في كل لوحة
    const props = editor.props;
    const r0 = props.render.bind(props);
    props.render = () => { r0(); upgradeColorInputs(props.body); };
    upgradeColorInputs(props.body);
  }

  /** شريط التابلت القديم لا يلزم على الجوال */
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

  // ===== الشريط العلوي =====
  buildTop() {
    const ed = this.ed, editor = this.editor;
    const B = (ic, label, fn, testid) => btn(ic, label, fn, { iconOnly: true, testid, title: label, size: 20 });
    this.tHome = B('home', 'الرئيسية', (e) => this.homeMenu(e.currentTarget), 'm-home');
    this.tSelect = B('select', 'تحديد', () => { ed.tool = 'select'; ed.emit('tool'); editor.stage.invalidate(); }, 'm-select');
    this.tReplay = B('replay', 'إعادة', () => this.replay(), 'm-replay');
    this.tLens = B('search', 'عدسة', (e) => this.lens(e.currentTarget), 'm-lens');
    this.tUndo = B('undo', 'تراجع', () => ed.undo(), 'm-undo');
    this.tRedo = B('redo', 'إعادة', () => ed.redo(), 'm-redo');
    this.tPlay = B('play', 'تشغيل', () => editor.togglePlay(), 'm-play');
    this.tCancel = B('close', 'إلغاء', () => this.requestCancel(), 'iso-cancel');
    this.tOk = B('check', 'اعتماد', () => this.exitIso(false), 'iso-ok');
    this.tCancel.classList.add('cancel'); this.tOk.classList.add('ok');
    this.top = h('header.m-top', { 'data-testid': 'm-top' }, this.tHome, this.tCancel, this.tOk, h('span.grow'), this.tSelect, this.tReplay, this.tLens, this.tUndo, this.tRedo, this.tPlay);
    // الأوامر الأساسية تبقى ظاهرة دائمًا
    editor.el.prepend(this.top);
    this.updateTop();
  }

  updateTop() {
    const ed = this.ed;
    if (!this.top) return;
    this.tUndo.disabled = !ed.history.canUndo() && !ed.trial;
    this.tRedo.disabled = !ed.history.canRedo();
    this.tSelect.classList.toggle('active', ed.tool === 'select');
    this.tPlay.innerHTML = icon(ed.playing ? 'pause' : 'play', 20);
    const iso = !!this.iso;
    this.tCancel.hidden = !iso; this.tOk.hidden = !iso;
    this.top.dataset.testid = iso ? 'iso-bar' : 'm-top';
  }

  homeMenu(anchor) {
    const ed = this.ed, editor = this.editor;
    menu(anchor, [
      { icon: 'plus__FilePlus', label: 'جديد', testid: 'hm-new', onClick: async () => { await ed.saveNow(); editor.destroy(); editor.onExit(); nav.newProject?.(); } },
      { icon: 'folder', label: 'فتح', testid: 'hm-open', onClick: () => this.openFile() },
      { icon: 'save', label: 'حفظ', testid: 'hm-save', onClick: async () => { await ed.saveNow(); toast('حُفظ'); } },
      { icon: 'download', label: 'حفظ باسم', testid: 'hm-saveas', onClick: () => this.saveAsDialog() },
      { icon: 'settings', label: 'إعدادات', testid: 'hm-settings', onClick: () => settingsDialog() },
      { icon: 'power', label: 'إنهاء', testid: 'hm-quit', onClick: async () => { await ed.saveNow(); editor.destroy(); editor.onExit(); } }
    ]);
  }

  /** حفظ باسم: الاسم والصيغة (مشروع لقطة، أو فيديو/صورة متحركة عبر نافذة التصدير) */
  saveAsDialog() {
    const ed = this.ed, p = ed.project;
    const name = h('input.text', { value: p.name, 'aria-label': 'الاسم', 'data-testid': 'saveas-name' });
    let fmt = 'haraka';
    const fmts = [{ id: 'haraka', label: 'لقطة' }, ...exportFormats.map((f) => ({ id: f.id, label: f.ext.toUpperCase() }))];
    const seg = h('div.seg.saveas-fmts', fmts.map((f) => h('button', { type: 'button', 'aria-pressed': f.id === fmt, dataset: { fmt: f.id },
      onclick: () => { fmt = f.id; for (const x of seg.children) x.setAttribute('aria-pressed', x.dataset.fmt === fmt); } }, f.label)));
    modal('حفظ باسم', h('div.saveas', name, seg), [
      { label: 'حفظ', icon: 'check', primary: true, testid: 'saveas-ok', onClick: async (close) => {
        if (name.value.trim()) { p.name = name.value.trim(); ed.commit(); }
        close();
        if (fmt === 'haraka') return this.saveAs();
        this.editor.stop();
        openExportDialog(ed, { format: fmt, transparent: !p.background });
      } }
    ]).el.dataset.testid = 'saveas-dialog';
  }

  /** ⟲: يعيد تشغيل حركة العنصر المختار من بدايتها */
  replay() {
    const ed = this.ed, editor = this.editor, l = ed.layer, p = ed.project;
    let t0 = 0;
    if (l) {
      const starts = [l.start || 0];
      const sc = (p.anims || []).some((a) => a.layerId === l.id) ? schedule(p) : null;
      for (const a of p.anims || []) if (a.layerId === l.id) starts.push(sc.get(a.id)?.t0 ?? 0);
      for (const k in l.tracks) if (l.tracks[k]?.length) starts.push(l.tracks[k][0].t);
      t0 = Math.max(0, Math.min(...starts) - 0.02);
    }
    editor.stop();
    ed.setTime(t0);
    editor.play();
  }

  /** 🔍: شريط تكبير صغير وزر ملاءمة */
  lens(anchor) {
    const st = this.editor.stage;
    document.querySelector('.lens-pop')?.remove();
    const r = h('input.slider', { type: 'range', min: 20, max: 800, step: 5, value: Math.round(st.zoom * 100), 'aria-label': 'تكبير', 'data-testid': 'lens-zoom',
      oninput: () => { st.zoom = r.value / 100; st.invalidate(); } });
    const pop = h('div.lens-pop', { 'data-testid': 'lens-pop' }, btn('fit', 'ملاءمة', () => { st.fit(); r.value = 100; }, { iconOnly: true, size: 20, testid: 'lens-fit' }), r);
    document.body.append(pop);
    const b = anchor.getBoundingClientRect();
    pop.style.top = b.bottom + 6 + 'px';
    setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (pop.contains(e.target) || anchor.contains(e.target)) return; pop.remove(); document.removeEventListener('pointerdown', off, true); }, true), 0);
  }

  buildTabs() {
    clear(this.tabs);
    for (const t of TABS) {
      if (t.mobileHidden) continue;
      const b = h('button.m-tab', { type: 'button', role: 'tab', 'aria-selected': String(this.tab === t.id), title: t.label, 'aria-label': t.label, 'data-testid': 'tab-' + t.id,
        onclick: () => { this.tab = t.id; this.buildTabs(); this.renderTools(); this.renderLayers(); } });
      b.innerHTML = icon(t.icon, 20);
      this.tabs.append(b);
    }
  }

  homeItems() {
    const ed = this.ed, editor = this.editor;
    return [
      { id: 'new', icon: 'plus__FilePlus', label: 'جديد', run: async () => { await ed.saveNow(); editor.destroy(); editor.onExit(); nav.newProject?.(); } },
      { id: 'open', icon: 'folder', label: 'فتح', run: () => this.openFile() },
      { id: 'save', icon: 'save', label: 'حفظ', run: async () => { await ed.saveNow(); toast('حُفظ'); } },
      { id: 'saveas', icon: 'download', label: 'حفظ باسم', run: () => this.saveAsDialog() },
      { id: 'quit', icon: 'power', label: 'إنهاء', run: async () => { await ed.saveNow(); editor.destroy(); editor.onExit(); } }
    ];
  }

  toolsFor(tab) {
    const ed = this.ed, editor = this.editor;
    const lib = editor.library;
    const stageTool = (id, label, ic) => {
      const t = toolbarTools.find((x) => x.id === id);
      return t && { id, icon: ic || t.icon, label, active: ed.tool === id, run: () => { ed.tool = ed.tool === id ? 'select' : id; ed.emit('tool'); editor.stage.invalidate(); } };
    };
    const creator = (testid, label) => { const c = libraryCreators.find((x) => x.testid === testid); return c && { id: testid, icon: c.icon, label, run: () => c.create(ed) }; };
    const list = {
      home: this.homeItems(),
      elements: [
        { id: 'library', icon: 'library', label: 'مكتبة', run: () => editor.togglePanel('library') },
        { id: 'image', icon: 'image', label: 'صورة', run: () => lib.importFiles() },
        { id: 'text', icon: 'font', label: 'نص', iso: { layer: 'any', ghost: false, page: 'text' }, cmds: (s) => s.textCmds() },
        { id: 'sticker', icon: 'sticker', label: 'ملصق', iso: { layer: 'any', ghost: false, page: 'sticker' }, cmds: (s) => s.stickerCmds() },
        creator('new-fx', 'جزيئات'),
        { id: 'importMine', icon: 'inbox', label: 'برامجي', run: () => openImportMine(editor) }
      ],
      presets: [],
      frames: [],
      keys: [
        { id: 'addkey', icon: 'key', label: 'مفتاح', run: () => { const l = ed.layer; if (!l) return toast('اختر طبقة'); ed.keyAll(l); ed.commit(); toast('◆ ' + ed.time.toFixed(2)); } },
        { id: 'transform', icon: 'sliders__Hash', label: 'قيم', iso: { secs: ['transform', 'key'] } },
        { id: 'autokey', icon: 'record', label: 'تلقائي', active: !!ed.autoKey, run: () => { editor.toggleAutoKey(); this.renderTools(); } },
        stageTool('perform', 'حي', 'hand'),
        { id: 'timeline', icon: 'timeline', label: 'خط', active: !editor.timeline.el.classList.contains('collapsed'), run: () => { editor.timeline.toggleCollapse(); this.renderTools(); } },
        { id: 'presets', icon: 'wand', label: 'حركات', iso: { secs: ['presets'] } },
        { id: 'pathsec', icon: 'path', label: 'مسار', iso: { secs: ['path'], tool: 'path' } },
        { id: 'parent', icon: 'link', label: 'ربط', iso: { secs: ['parent'] } }
      ],
      draw: [
        { id: 'drawsec', icon: 'brush__fountainPen', label: 'قلم', iso: { secs: ['draw'], tool: 'draw', layer: 'any' } },
        creator('new-drawing', 'لوح') && { ...creator('new-drawing', 'لوح'), icon: 'onion' }
      ],
      shape: [
        { id: 'puppetsec', icon: 'pin', label: 'دبابيس', iso: { secs: ['puppet'], tool: 'puppet' } }
      ],
      magic: [],
      adjust: [
        { id: 'adjust', icon: 'sliders', label: 'ضبط', iso: { secs: ['adjust'] } },
        { id: 'look', icon: 'palette', label: 'لون', cmds: [
          { icon: 'opacity', label: 'شفافية', prop: 'opacity' },
          { icon: 'blur', label: 'ضبابية', prop: 'blur', max: 60 },
          { icon: 'sun', label: 'سطوع', prop: 'brightness' },
          { icon: 'palette__Rainbow', label: 'صبغة', prop: 'tintAmount' },
          { icon: 'bucket__Palette', label: 'لون', color: 'tint' }
        ] },
        { id: 'blend', icon: 'layers', label: 'مزج', iso: { secs: ['blend'] } },
        { id: 'depth', icon: 'cube__Aperture', label: 'عمق', iso: { secs: ['depth'] } }
      ],
      fx: [
        { id: 'effects', icon: 'sparkle', label: 'مؤثرات', iso: { ghost: false, page: 'fx' }, cmds: () => [
          ...EFFECTS.map((e) => ({ id: 'fx-' + e.id, icon: FX_ICON[e.id] || 'sparkle', label: FX_WORD[e.id] || e.label, prop: e.on })),
          { id: 'fxmore', icon: 'sliders', label: 'تفاصيل', secs: ['effects'] }
        ] },
        { id: 'fx', icon: 'wand__particles', label: 'جزيئات', iso: { secs: ['fxasset'] } },
        { id: 'cinesec', icon: 'video', label: 'حية', iso: { secs: ['cine'], tool: 'cine' } },
        { id: 'textfx', icon: 'font__Type', label: 'كتابة', iso: { secs: ['textfx'] } }
      ],
      scene: [
        { id: 'scene', icon: 'settings__Clapperboard', label: 'مشهد', iso: { secs: ['scene'], layer: false } },
        { id: 'camera', icon: 'camera__Camera', label: 'كاميرا', iso: { secs: ['camera'], layer: false } },
        { id: 'audio', icon: 'audio', label: 'صوت', iso: { secs: ['audio'], layer: false } }
      ]
    }[tab] || [];
    return [...tabTools.filter((t) => t.tab === tab && (!t.when || t.when(this))), ...list].filter(Boolean);
  }

  renderTools() {
    clear(this.tools);
    clear(this.panel);
    let replaces = false;
    if (isMobile()) for (const p of tabPanels) if (p.tab === this.tab) { const el = p.el(this); if (el) { this.panel.append(el); replaces ||= !!p.replacesLayers; } }
    this.layers.hidden = replaces; // شريط الإطارات يحل محل شريط الطبقات
    for (const t of this.toolsFor(this.tab)) {
      const b = h('button.m-tool', { type: 'button', title: t.label, 'aria-label': t.label, 'data-testid': 'mt-' + t.id,
        onclick: () => this.runTool(t) });
      b.innerHTML = icon(t.icon, 20);
      if (typeof t.isActive === 'function' ? t.isActive(this) : t.active) { b.classList.add('active'); b.setAttribute('aria-pressed', 'true'); }
      this.tools.append(b);
    }
  }

  runTool(t) {
    if (t.iso || t.cmds) return this.enterIso(t);
    t.run(this);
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
    const blob = await exportProjectFile(this.ed.project);
    downloadBlob(blob, safeName(this.ed.project.name) + '.haraka');
  }

  // ===== شريط الطبقات =====
  scheduleLayers() { clearTimeout(this.lt); this.lt = setTimeout(() => this.renderLayers(), 120); }

  renderLayers() {
    const ed = this.ed, editor = this.editor;
    clear(this.layers);
    this.layers.append(btn('plus', 'إضافة', (e) => addMenu(editor, e.currentTarget), { iconOnly: true, size: 20, cls: 'm-add', testid: 'm-library', title: 'إضافة' }),
      btn('sliders__Info', 'خصائص', () => editor.togglePanel('props'), { iconOnly: true, size: 20, cls: 'm-add', testid: 'm-props', title: 'خصائص' }));
    const p = ed.project;
    const layers = p.layers.filter((l) => !l.isCamera).slice().reverse(); // الأعلى أولًا
    for (const l of layers) {
      const sel = this.multi ? this.multi.has(l.id) : ed.selectedLayerId === l.id;
      const c = h('canvas', { width: 40, height: 40 });
      const item = h('div.m-layer' + (sel ? '.sel' : '') + (l.visible ? '' : '.off') + (this.multi ? '.multi' : ''), { 'data-id': l.id, 'data-testid': 'm-layer', title: l.name, 'aria-label': l.name, role: 'button', tabIndex: 0,
        onclick: () => this.tapLayer(l) },
        c, l.locked ? h('span.m-lock', { html: icon('lock', 12) }) : '');
      this.layers.append(item);
      this.thumb(c, l);
    }
    const s = this.layers.querySelector('.m-layer.sel');
    s?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    this.renderMultiBar();
  }

  tapLayer(l) {
    const ed = this.ed;
    if (this.justDragged) return;
    if (this.multi) {
      this.multi.has(l.id) ? this.multi.delete(l.id) : this.multi.add(l.id);
      if (!this.multi.size) this.multi = null;
      this.renderLayers();
      return;
    }
    // ضغطة على الطبقة المختارة تفتح قائمتها
    if (ed.selectedLayerId === l.id) { const el = this.layers.querySelector(`[data-id="${l.id}"]`); return this.layerMenu(el, l); }
    ed.select(l.id);
  }

  thumb(c, l) {
    const p = this.ed.project;
    const g = c.getContext('2d');
    const S = c.width;
    g.fillStyle = '#2A2A2A'; g.fillRect(0, 0, S, S);
    try {
      const k = S / Math.max(p.width, p.height);
      const w = p.width * k, hh = p.height * k;
      const off = document.createElement('canvas'); off.width = Math.max(1, Math.round(w)); off.height = Math.max(1, Math.round(hh));
      renderFrame(off.getContext('2d'), { ...p, background: null, layers: [l] }, this.ed.time, { cache: this.ed.cache, lowRes: true, transparent: true, preview: true });
      g.drawImage(off, (S - w) / 2, (S - hh) / 2);
    } catch { /* المصغرة اختيارية */ }
  }

  layerMenu(anchor, l) {
    const ed = this.ed, props = this.editor.props;
    menu(anchor, [
      { icon: 'copy', label: 'تكرار', testid: 'lm-duplicate', onClick: () => props.duplicate(l) },
      { icon: l.visible ? 'eyeOff' : 'eye', label: l.visible ? 'إخفاء' : 'إظهار', testid: 'lm-visible', onClick: () => { l.visible = !l.visible; ed.commit(); } },
      { icon: 'lock', label: l.locked ? 'فتح' : 'قفل', testid: 'lm-lock', onClick: () => { l.locked = !l.locked; ed.commit(); } },
      { icon: 'chevronUp', label: 'أمام', testid: 'lm-forward', onClick: () => props.reorder(l, 1) },
      { icon: 'chevronDown', label: 'خلف', testid: 'lm-back', onClick: () => props.reorder(l, -1) },
      { icon: 'unlink', label: 'فصل', testid: 'lm-detach', onClick: () => props.detach(l) },
      '-',
      { icon: 'trash', label: 'حذف', danger: true, testid: 'lm-delete', onClick: () => props.remove(l) }
    ]);
  }

  // ===== التحديد المتعدد =====
  startMulti(id) {
    this.multi = new Set([id]);
    this.ed.select(null);
    navigator.vibrate?.(15);
    this.renderLayers();
  }

  renderMultiBar() {
    const bar = this.multiBar;
    clear(bar);
    bar.hidden = !this.multi;
    if (!this.multi) return;
    const B = (ic, label, fn, id) => btn(ic, label, fn, { iconOnly: true, size: 20, testid: 'mb-' + id, title: label });
    bar.append(
      B('close', 'إلغاء', () => { this.multi = null; this.renderLayers(); }, 'cancel'),
      h('span.mb-count', String(this.multi.size)),
      h('span.grow'),
      B('merge', 'دمج', () => this.mergeSelected(), 'merge'),
      B('group', 'تجميع', () => this.groupSelected(), 'group'),
      B('alignH', 'محاذاة', (e) => this.alignMenu(e.currentTarget), 'align'),
      B('trash', 'حذف', () => this.deleteSelected(), 'delete'));
  }

  selectedLayers() { const p = this.ed.project; return p.layers.filter((l) => this.multi?.has(l.id)); }

  async deleteSelected() {
    const ed = this.ed, list = this.selectedLayers();
    if (!list.length) return;
    if (!(await confirmBox('حذف', `${list.length} ×`, 'حذف'))) return;
    const ids = new Set(list.map((l) => l.id));
    ed.project.layers = ed.project.layers.filter((l) => !ids.has(l.id));
    if (ed.project.anims) ed.project.anims = ed.project.anims.filter((a) => !ids.has(a.layerId));
    for (const l of ed.project.layers) if (ids.has(l.parentId)) l.parentId = null;
    this.multi = null; ed.select(null); ed.commit();
  }

  alignMenu(anchor) {
    const ed = this.ed, list = this.selectedLayers().filter((l) => !l.parentId);
    if (list.length < 2) return toast('اختر طبقتين');
    const first = evalLayer(list[0], ed.time);
    const set = (k) => { for (const l of list.slice(1)) ed.setProp(l, k, first[k]); ed.commit(); };
    const ctr = (k, v) => { for (const l of list) ed.setProp(l, k, v); ed.commit(); };
    menu(anchor, [
      { icon: 'flipY', label: 'عمودي', testid: 'al-x', onClick: () => set('x') },
      { icon: 'flipX', label: 'أفقي', testid: 'al-y', onClick: () => set('y') },
      { icon: 'fit', label: 'وسط', testid: 'al-center', onClick: () => { ctr('x', ed.project.width / 2); ctr('y', ed.project.height / 2); } }
    ]);
  }

  /** صندوق الطبقات في إحداثيات المشروع */
  bbox(list) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const l of list) for (const [x, y] of layerCorners(this.ed.project, l, this.ed.time)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { x0, y0, x1, y1, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
  }

  /** تجميع: طبقة أم فارغة يتبعها المختار (تحريكها يحرّكها معًا) */
  groupSelected() {
    const ed = this.ed, p = ed.project, list = this.selectedLayers().filter((l) => !l.parentId);
    if (list.length < 2) return toast('اختر طبقتين');
    const b = this.bbox(list);
    const asset = createAsset('group', { name: 'مجموعة', width: Math.round(b.w), height: Math.round(b.h) });
    p.assets.push(asset);
    const g = createLayer(p, asset, { name: 'مجموعة' });
    g.props.x = b.x0 + b.w / 2; g.props.y = b.y0 + b.h / 2; g.props.scale = 1;
    const cx = g.props.x, cy = g.props.y;
    for (const l of list) {
      l.parentId = g.id;
      l.props.x -= cx; l.props.y -= cy;
      for (const k of ['x', 'y']) for (const key of l.tracks[k] || []) key.v -= k === 'x' ? cx : cy;
    }
    const top = Math.max(...list.map((l) => p.layers.indexOf(l)));
    p.layers.splice(top + 1, 0, g);
    this.multi = null; ed.select(g.id); ed.commit();
  }

  /** دمج: صورة واحدة من الطبقات المختارة عند الزمن الحالي */
  async mergeSelected() {
    const ed = this.ed, p = ed.project, list = this.selectedLayers();
    if (list.length < 2) return toast('اختر طبقتين');
    const b = this.bbox(list);
    const c = document.createElement('canvas');
    c.width = Math.round(b.w); c.height = Math.round(b.h);
    const order = p.layers.filter((l) => list.includes(l) || list.some((x) => x.id === l.parentId));
    renderFrame(c.getContext('2d'), { ...p, width: p.width, height: p.height, background: null, layers: order.length ? order : list }, ed.time,
      { cache: ed.cache, transparent: true, viewMatrix: [1, 0, 0, 1, -b.x0, -b.y0], outW: c.width, outH: c.height });
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    const blobKey = uid('blob');
    await putBlob(blobKey, blob);
    const asset = createAsset('image', { name: 'مدمجة', width: c.width, height: c.height, blobKey, mime: 'image/png' });
    p.assets.push(asset);
    await ed.cache.ensure(asset);
    const L = createLayer(p, asset, { name: 'مدمجة' });
    L.props.x = b.x0 + b.w / 2; L.props.y = b.y0 + b.h / 2; L.props.scale = 1;
    const ids = new Set(list.map((l) => l.id));
    const at = Math.max(...list.map((l) => p.layers.indexOf(l)));
    p.layers.splice(at + 1, 0, L);
    p.layers = p.layers.filter((l) => !ids.has(l.id));
    if (p.anims) p.anims = p.anims.filter((a) => !ids.has(a.layerId));
    this.multi = null; ed.select(L.id); ed.commit();
  }

  /** ضغطة مطوّلة ثم سحب: إعادة الترتيب. ضغطة مطوّلة دون حركة: التحديد المتعدد */
  setupDrag() {
    const strip = this.layers;
    let timer = null, drag = null;
    const cancel = () => { clearTimeout(timer); timer = null; };
    strip.addEventListener('pointerdown', (e) => {
      const item = e.target.closest('.m-layer');
      if (!item) return;
      const x0 = e.clientX, y0 = e.clientY;
      cancel();
      timer = setTimeout(() => {
        drag = { id: item.dataset.id, item, x0, moved: false };
        item.classList.add('dragging');
        navigator.vibrate?.(15);
      }, 380);
      const mv = (ev) => {
        if (!drag) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) cancel(); return; }
        if (Math.abs(ev.clientX - drag.x0) > 6) drag.moved = true;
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
        this.justDragged = true; setTimeout(() => { this.justDragged = false; }, 60);
        if (!d.moved && !this.multi) return this.startMulti(d.id);
        if (d.over) this.moveLayer(d.id, d.over); else this.renderLayers();
      };
      window.addEventListener('pointermove', mv);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
    strip.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
    strip.addEventListener('contextmenu', (e) => { if (e.target.closest('.m-layer')) e.preventDefault(); });
  }

  moveLayer(id, targetId) {
    const arr = this.ed.project.layers;
    const i = arr.findIndex((l) => l.id === id), j = arr.findIndex((l) => l.id === targetId);
    if (i < 0 || j < 0 || i === j) return this.renderLayers();
    const [l] = arr.splice(i, 1);
    arr.splice(j, 0, l);
    this.ed.commit();
  }

  // ===== الإيماءات وقائمة السياق على المشهد =====
  setupStageGestures() {
    const ed = this.ed, editor = this.editor, cv = editor.stage.canvas;
    const pts = new Map();
    let g = null, lp = null;
    const clearLp = () => { clearTimeout(lp); lp = null; };
    cv.addEventListener('pointerdown', (e) => {
      if (!isMobile() || e.pointerType === 'mouse') return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
      if (pts.size === 1) {
        g = { t0: performance.now(), max: 1, moved: false, snap: ed.history.current, d0: 0, zoom0: editor.stage.zoom };
        clearLp();
        lp = setTimeout(() => { if (g && !g.moved && pts.size === 1) { g.ctx = true; this.stageMenu(e.clientX, e.clientY); } }, 560);
      } else {
        clearLp();
        if (g) { g.max = Math.max(g.max, pts.size); if (pts.size === 2) { const [a, b] = [...pts.values()]; g.d0 = Math.hypot(a.x - b.x, a.y - b.y); } }
      }
    }, true);
    cv.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p || !g) return;
      p.x = e.clientX; p.y = e.clientY;
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > 10) { g.moved = true; clearLp(); }
      if (pts.size === 2 && g.d0) { const [a, b] = [...pts.values()]; g.d1 = Math.hypot(a.x - b.x, a.y - b.y); }
    }, true);
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      clearLp();
      if (pts.size || !g) return;
      const G = g; g = null;
      if (G.ctx || !gesturesOn()) return;
      const dt = performance.now() - G.t0;
      // قرصة سريعة: ملاءمة المساحة للشاشة
      if (G.max === 2 && G.d0 && G.d1 && dt < 400 && Math.abs(G.d1 / G.d0 - 1) > 0.25) {
        if (ed.history.current !== G.snap) ed.undo();
        editor.stage.fit();
        return;
      }
      if (G.moved || dt > 350) return;
      if (G.max === 2) { if (ed.history.current !== G.snap) ed.undo(); ed.undo(); miniToast('↶'); }
      else if (G.max >= 3) { if (ed.history.current !== G.snap) ed.undo(); ed.redo(); miniToast('↷'); }
    };
    cv.addEventListener('pointerup', up, true);
    cv.addEventListener('pointercancel', up, true);
    cv.addEventListener('contextmenu', (e) => { if (isMobile()) e.preventDefault(); });
  }

  /** قائمة السياق بحسب الأداة الحالية */
  stageMenu(x, y) {
    const ed = this.ed, editor = this.editor, props = editor.props, l = ed.layer;
    navigator.vibrate?.(12);
    const extra = ctxItems[ed.tool]?.(this) || [];
    let items;
    if (extra.length) items = [...extra, { id: 'done', icon: 'check', label: 'إنهاء', run: () => { ed.tool = 'select'; ed.emit('tool'); } }];
    else if (l) items = [
      { id: 'copy', icon: 'copy', label: 'نسخ', run: () => { clipboard = JSON.parse(JSON.stringify(l)); toast('نُسخ'); } },
      { id: 'paste', icon: 'paste', label: 'لصق', disabled: !clipboard, run: () => this.paste() },
      { id: 'dup', icon: 'layers', label: 'تكرار', run: () => props.duplicate(l) },
      { id: 'key', icon: 'key', label: 'مفتاح', run: () => { ed.keyAll(l); ed.commit(); } },
      { id: 'front', icon: 'chevronUp', label: 'أمام', run: () => props.reorder(l, 1) },
      { id: 'back', icon: 'chevronDown', label: 'خلف', run: () => props.reorder(l, -1) },
      { id: 'delete', icon: 'trash', label: 'حذف', danger: true, run: () => props.remove(l) }
    ];
    else items = [
      { id: 'all', icon: 'selectAll', label: 'الكل', run: () => { this.multi = new Set(ed.project.layers.filter((x) => !x.isCamera).map((x) => x.id)); if (!this.multi.size) this.multi = null; this.renderLayers(); } },
      { id: 'copy', icon: 'copy', label: 'نسخ', disabled: true, run: () => {} },
      { id: 'paste', icon: 'paste', label: 'لصق', disabled: !clipboard, run: () => this.paste() },
      { id: 'delete', icon: 'trash', label: 'حذف', disabled: true, run: () => {} }
    ];
    ctxMenu(x, y, items);
  }

  paste() {
    const ed = this.ed, p = ed.project;
    if (!clipboard || !getAsset(p, clipboard.assetId)) return toast('لا شيء للّصق');
    const c = JSON.parse(JSON.stringify(clipboard));
    c.id = uid('lyr'); c.parentId = null;
    c.props.x += 30; c.props.y += 30;
    for (const k of ['x', 'y']) for (const key of c.tracks[k] || []) key.v += 30;
    p.layers.push(c);
    ed.select(c.id); ed.commit();
  }

  // ===== صفحة العزل =====
  buildIso() {
    const ed = this.ed, editor = this.editor;
    // شبح بقية الطبقات: أيقونة وشريط رفيع
    this.dim = h('input.slider.thin', { type: 'range', min: 0, max: 100, step: 1, value: 30, 'aria-label': 'شبح', 'data-testid': 'iso-dim',
      oninput: () => { if (ed.isolate) { ed.isolate.alpha = this.dim.value / 100; editor.stage.invalidate(); } } });
    this.dimRow = h('label.iso-dim', { title: 'شبح' }, h('span', { html: icon('ghost', 18) }), this.dim);
    this.isoCtl = h('div.iso-ctl', { 'data-testid': 'iso-ctl' });
    this.isoCmds = h('div.iso-cmds', { role: 'toolbar', 'data-testid': 'iso-cmds' });
    this.isoSheet = h('div.iso-sheet', { 'data-testid': 'iso-sheet' }, this.dimRow, this.isoCtl, this.isoCmds);
    // شريط الصفحة: المشهد كاملًا بلقطاته وعناصره، ومقبضا «من، إلى» للعنصر أو الحركة المختارة
    this.pageStrip = timeStrip(ed, { film: true, keep: true, testid: 'page-strip', target: () => this.pageTarget() });
    editor.el.append(this.pageStrip.el);
    this.isoBar = this.top; // الشريط العلوي نفسه يحمل ✕ و✓
    this.top.dataset.iso = '';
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
    // ضغطة مطوّلة على صف الأوامر: تظهر الأوامر بكلماتها
    let t = null;
    this.isoCmds.addEventListener('pointerdown', () => { clearTimeout(t); t = setTimeout(() => this.isoCmds.classList.add('words'), 520); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) this.isoCmds.addEventListener(ev, () => clearTimeout(t));
    document.addEventListener('pointerdown', (e) => { if (!this.isoCmds.contains(e.target)) this.isoCmds.classList.remove('words'); }, true);
  }

  filterProps() {
    const body = this.editor.props.body;
    const f = (this.iso && (!this.iso.cmdTool || this.iso.cmd?.secs) && this.iso) || (!isMobile() && this.panelFilter) || null;
    body.querySelector('.pf-bar')?.remove();
    for (const el of body.children) {
      el.hidden = !!f && !(f.secs.includes(el.dataset.sec));
      if (f?.open && !el.hidden) for (const d of el.querySelectorAll('details.more')) d.open = true;
    }
    if (this.iso) requestAnimationFrame(() => this.pageStrip?.refresh());
    if (f) {
      const any = [...body.children].some((el) => !el.hidden);
      if (!any && !body.querySelector('.iso-empty')) body.append(h('p.muted.iso-empty', '—'));
    }
    if (!this.iso && f) {
      body.prepend(h('div.pf-bar', { 'data-testid': 'pf-bar' }, h('strong', f.label || ''), h('span.grow'),
        btn('close', 'الكل', () => { this.panelFilter = null; this.editor.props.render(); this.editor.shells?.renderTabletTools(); }, { iconOnly: true, testid: 'pf-clear' })));
    }
  }

  enterIso(t) {
    const ed = this.ed, editor = this.editor;
    const iso = t.iso || { secs: [] };
    const needLayer = iso.layer === undefined || iso.layer === true;
    if (needLayer && !ed.layer) { toast('اختر طبقة'); return; }
    if (ed.trial) ed.acceptTry();
    editor.closePanels();
    if (iso.layer === false) ed.select(null);
    this.iso = { ...iso, needLayer, label: t.label, snap: ed.history.current, tool0: ed.tool, cmdTool: t.cmds ? t : null };
    if (iso.tool) { ed.tool = iso.tool; ed.emit('tool'); }
    ed.isolate = ed.layer && iso.ghost !== false ? { id: ed.layer.id, alpha: this.dim.value / 100 } : null;
    this.dimRow.hidden = !ed.isolate;
    clear(this.isoCtl); clear(this.isoCmds);
    this.isoCmds.hidden = !t.cmds;
    if (t.cmds) this.buildCmds(t);
    else this.isoCtl.append(editor.props.el);
    editor.el.classList.add('isolating');
    editor.props.render();
    this.updateTop();
    history.pushState({ iso: 1 }, '');
    editor.stage.invalidate();
    requestAnimationFrame(() => { editor.stage.resize?.(); this.pageStrip.refresh(); this.pageStrip.redraw(); });
  }

  /** هدف مقبضي الشريط: مدى معروض داخل الإعدادات (حركة، مسار…) وإلا مدى العنصر المختار */
  pageTarget() {
    if (!this.iso) return null;
    for (const s of this.isoCtl.querySelectorAll('.tstrip')) if (s.offsetParent !== null || s.closest('.iso-sheet')) { const t = s._target?.(); if (t) return t; }
    const l = this.ed.layer;
    if (!l) return null;
    const type = getAsset(this.ed.project, l.assetId)?.type;
    return layerRange(this.ed, l, type === 'text' ? '#2ec4b6' : '#ff9f43');
  }

  /** عنصر جديد يُضاف داخل صفحة: يبدأ عند المؤشر ويدوم ثانيتين، ويُعدَّل بالمقبضين */
  placeNext() {
    const ed = this.ed;
    const ids = new Set(ed.project.layers.map((l) => l.id));
    let off = null;
    const done = () => { off?.(); off = null; };
    off = ed.on('change', () => {
      const nl = ed.project.layers.find((l) => !ids.has(l.id));
      if (!nl) return;
      done();
      const D = ed.project.duration, fps = ed.project.fps || 30;
      let s = snapToFrame(ed.time, fps);
      if (D - s < 0.5) s = Math.max(0, snapToFrame(D - 2, fps));
      nl.start = s; nl.end = Math.min(D, s + 2) >= D - 1e-6 ? null : Math.min(D, s + 2);
      ed.select(nl.id);
      ed.commit();
    });
    setTimeout(done, 120000);
  }

  /** صفحة النص: إضافة وتحرير وحركة وكتابة، والزمن بالمقبضين */
  textCmds() {
    const ed = this.ed;
    const textLayer = () => { const l = ed.layer; return l && getAsset(ed.project, l.assetId)?.type === 'text' ? l : null; };
    return [
      { id: 'new', icon: 'plus', label: 'جديد', run: () => { this.placeNext(); libraryCreators.find((x) => x.testid === 'new-text')?.create(ed); } },
      { id: 'edit', icon: 'edit', label: 'تحرير', run: async () => { const l = textLayer(); if (!l) return toast('اختر نصًا'); (await import('../features/phase4.js')).textDialog(ed, getAsset(ed.project, l.assetId)); } },
      { id: 'tanim', icon: 'star', label: 'حركة', secs: ['anims-add', 'anims'] },
      { id: 'tfx', icon: 'font__Type', label: 'كتابة', secs: ['textfx'] },
      { icon: 'opacity', label: 'شفافية', prop: 'opacity' }
    ];
  }

  /** صفحة الملصقات: صور وGIF المشروع ومجموعتي، وإضافة من الجهاز */
  stickerCmds() {
    const ed = this.ed, editor = this.editor;
    const grid = () => {
      const box = h('div.stk-grid', { 'data-testid': 'sticker-grid' });
      const fill = () => {
        clear(box);
        box.append(btn('plus', 'من الجهاز', () => { this.placeNext(); editor.library.importFiles(); }, { iconOnly: true, size: 20, testid: 'sticker-import' }));
        for (const a of ed.project.assets) {
          if (!['image', 'gif', 'svg', 'drawing'].includes(a.type)) continue;
          const b = h('button.stk', { type: 'button', title: a.name, 'aria-label': a.name, 'data-testid': 'sticker-item', onclick: () => { this.placeNext(); editor.library.addInstance(a); } });
          const e = ed.cache.entry(a.id);
          const url = (e?.kind === 'image' && e.url) || a.thumb;
          if (url) b.style.backgroundImage = `url("${url}")`; else b.innerHTML = icon('image', 20);
          box.append(b);
        }
      };
      fill();
      return box;
    };
    return [
      { id: 'stk-add', icon: 'plus', label: 'إضافة', panel: grid },
      { id: 'stk-anim', icon: 'star', label: 'حركة', secs: ['anims-add', 'anims'] },
      { icon: 'opacity', label: 'شفافية', prop: 'opacity' },
      { icon: 'rotate', label: 'دوران', prop: 'rotation', min: -180, max: 180 }
    ];
  }

  /** صف أوامر الأداة وشريط واحد للأمر المختار */
  buildCmds(t) {
    const cmds = typeof t.cmds === 'function' ? t.cmds(this) : t.cmds;
    this.iso.cmds = cmds;
    cmds.forEach((c, i) => {
      const b = h('button.iso-cmd', { type: 'button', title: c.label, 'aria-label': c.label, 'data-testid': 'cmd-' + (c.id || c.prop || c.color || i), onclick: () => this.pickCmd(i) });
      b.innerHTML = icon(c.icon, 20) + `<span>${c.label}</span>`;
      if (c.isActive?.(this)) b.classList.add('on');
      this.isoCmds.append(b);
    });
    const first = cmds.findIndex((c) => c.panel || c.prop || c.color || c.secs);
    if (first >= 0) this.pickCmd(first);
  }

  pickCmd(i) {
    const ed = this.ed, c = this.iso.cmds[i];
    if (!c) return;
    if (c.run) { c.run(this); for (const [k, b] of [...this.isoCmds.children].entries()) b.classList.toggle('on', !!this.iso.cmds[k].isActive?.(this)); if (!c.prop && !c.color && !c.secs) return; }
    [...this.isoCmds.children].forEach((b, k) => b.classList.toggle('active', k === i));
    this.iso.cmd = c;
    clear(this.isoCtl);
    const l = ed.layer;
    if (c.panel) { this.isoCtl.append(c.panel(this)); this.ctlRefresh = null; return; }
    if (c.secs) {
      this.iso.secs = c.secs; this.iso.cmdTool = null;
      this.isoCtl.append(this.editor.props.el); this.editor.props.render();
      this.iso.cmdTool = true;
      return;
    }
    if (!l) return;
    if (c.color) {
      const key = this.keyBtn(c.color);
      const pick = hslPicker(evalLayer(l, ed.time)[c.color], (v) => { ed.setProp(l, c.color, v); this.liveSoon(); }, (v) => { ed.setProp(l, c.color, v); ed.commit(); }, { label: c.label });
      this.isoCtl.append(h('div.cmd-ctl', key, pick));
      this.ctlRefresh = () => { pick.set(evalLayer(l, ed.time)[c.color]); this.paintKey(key, c.color); };
      return;
    }
    const d = PROPS[c.prop] || {};
    const pct = d.pct;
    const min = c.min ?? (pct ? d.min * 100 : d.min ?? 0), max = c.max ?? (pct ? d.max * 100 : d.max ?? 100);
    const step = c.step ?? (pct ? 1 : d.step || 1);
    const toUi = (v) => (pct ? v * 100 : v), fromUi = (v) => (pct ? v / 100 : v);
    const out = h('output.cmd-val');
    const r = h('input.slider.thin', { type: 'range', min, max, step, 'aria-label': c.label, 'data-testid': 'cmd-slider' });
    const key = this.keyBtn(c.prop);
    r.addEventListener('input', () => { ed.setProp(l, c.prop, fromUi(+r.value)); out.textContent = Math.round(+r.value) + (pct ? '%' : d.unit === '°' ? '°' : ''); this.liveSoon(); });
    r.addEventListener('change', () => ed.commit());
    this.isoCtl.append(h('div.cmd-ctl', key, r, out));
    this.ctlRefresh = () => { if (document.activeElement === r || r.classList.contains('dragging')) return; const v = toUi(evalLayer(l, ed.time)[c.prop]); r.value = v; out.textContent = Math.round(v) + (pct ? '%' : d.unit === '°' ? '°' : ''); this.paintKey(key, c.prop); };
    this.ctlRefresh();
  }

  /** زر ◆: مفتاح لهذه الخاصية عند الزمن الحالي (يصنع الحركة) */
  keyBtn(prop) {
    const ed = this.ed;
    const b = h('button.cmd-key', { type: 'button', title: 'مفتاح', 'aria-label': 'مفتاح', 'data-testid': 'cmd-key', html: icon('key', 18),
      onclick: () => {
        const l = ed.layer; if (!l) return;
        const tr = l.tracks[prop] ||= [];
        const i = findKeyIndex(tr, ed.localTime(l), 1e-4);
        if (i >= 0) { tr.splice(i, 1); if (!tr.length) delete l.tracks[prop]; } else ed.setProp(l, prop, evalLayer(l, ed.time)[prop], { forceKey: true });
        ed.commit();
      } });
    return b;
  }
  paintKey(b, prop) {
    const l = this.ed.layer;
    const on = l && findKeyIndex(l.tracks[prop], this.ed.localTime(l), 1e-4) >= 0;
    b.innerHTML = icon(on ? 'keyFill' : 'key', 18);
    b.classList.toggle('has', !!l?.tracks[prop]?.length);
  }
  refreshCtl() { this.ctlRefresh?.(); }
  /** إشعار التغيير مرة في كل إطار على الأكثر (الشريط يرسل عشرات الأحداث في الثانية) */
  liveSoon() { if (this.lraf) return; this.lraf = requestAnimationFrame(() => { this.lraf = 0; this.ed.live(); }); }

  async requestCancel() {
    if (!this.iso) return;
    const changed = this.ed.history.current !== this.iso.snap || this.ed.trial;
    if (changed && !(await confirmBox('إلغاء', 'تجاهل التغييرات؟', 'تجاهل'))) return;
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
    this.ctlRefresh = null;
    ed.isolate = null;
    ed.tool = iso.tool0 === 'hand' ? 'select' : iso.tool0;
    if (iso.tool && ed.tool === iso.tool) ed.tool = 'select';
    ed.emit('tool');
    editor.workspace.append(editor.props.el);
    editor.el.classList.remove('isolating');
    editor.props.render();
    if (history.state?.iso) { this.ignorePop = true; history.back(); }
    this.updateTop();
    editor.stage.invalidate();
    requestAnimationFrame(() => editor.stage.resize?.());
  }

  // توافق مع الكود القديم
  updateIsoUndo() { this.updateTop(); }
  updateIsoTools() {}
}

editorPlugins.push((editor) => { editor.mobile = new MobileShell(editor); });
export { worldMatrix };
