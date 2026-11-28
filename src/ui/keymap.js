// الأوامر واختصارات لوحة المفاتيح (قابلة للتعديل وتُحفظ في هذا الجهاز).
// الاختصارات تُقرأ من مكان المفتاح (e.code) لا من الحرف، فتعمل مع لوحة المفاتيح العربية أيضًا.
import { h, btn, clear, toast, modal, confirmBox } from './dom.js';
import { editorPlugins } from './editor.js';
import { openExportDialog } from './exportDialog.js';
import { nav } from './nav.js';
import * as guideMod from './guide.js';
const { openModesGuide } = guideMod;
import { uiMode, storedTheme, setStoredTheme } from './uimode.js';
import { settingsDialog } from './home.js';
import { libraryCreators } from './library.js';
import { TABS } from './mobile.js';
import { copyKeys, pasteKeys, reverseKeys } from '../features/keytools.js';
import { actions as frameActions, enableFrames, goFrame } from '../features/frames.js';
import { hasFrames } from '../core/frames.js';
import { openImportMine } from './mine.js';

const STORE = 'haraka-keys';

/** كل أوامر البرنامج: تظهر في القوائم وصفحة الاختصارات */
export const ACTIONS = [
  { id: 'new', label: 'مشروع جديد', icon: 'plus', group: 'ملف' },
  { id: 'open', label: 'فتح ملف مشروع', icon: 'folder', group: 'ملف', key: 'Ctrl+O' },
  { id: 'save', label: 'حفظ', icon: 'save', group: 'ملف', key: 'Ctrl+S' },
  { id: 'saveas', label: 'حفظ باسم (ملف)', icon: 'download', group: 'ملف', key: 'Ctrl+Shift+S' },
  { id: 'import', label: 'استيراد ملفات', icon: 'import', group: 'ملف', key: 'Ctrl+I' },
  { id: 'importMine', label: 'استيراد من برامجي', icon: 'inbox', group: 'ملف' },
  { id: 'export', label: 'تصدير', icon: 'export', group: 'ملف', key: 'Ctrl+E' },
  { id: 'send', label: 'إرسال إلى برامجي', icon: 'send', group: 'ملف' },
  { id: 'home', label: 'رجوع إلى المشاريع', icon: 'home', group: 'ملف' },
  { id: 'undo', label: 'تراجع', icon: 'undo', group: 'تحرير', key: 'Ctrl+Z' },
  { id: 'redo', label: 'إعادة', icon: 'redo', group: 'تحرير', key: 'Ctrl+Shift+Z' },
  { id: 'duplicate', label: 'تكرار الطبقة', icon: 'copy', group: 'تحرير', key: 'Ctrl+D' },
  { id: 'delete', label: 'حذف الطبقة أو المفتاح', icon: 'trash', group: 'تحرير' },
  { id: 'copyKeys', label: 'نسخ المفاتيح', icon: 'copy', group: 'تحرير', key: 'Ctrl+C' },
  { id: 'pasteKeys', label: 'لصق المفاتيح', icon: 'import', group: 'تحرير', key: 'Ctrl+V' },
  { id: 'reverseKeys', label: 'عكس المفاتيح', icon: 'loop', group: 'تحرير' },
  { id: 'shortcuts', label: 'اختصارات لوحة المفاتيح', icon: 'keyboard', group: 'تحرير', key: 'Ctrl+/' },
  { id: 'settings', label: 'الإعدادات', icon: 'settings', group: 'تحرير' },
  { id: 'library', label: 'المكتبة', icon: 'library', group: 'طبقة', key: 'L' },
  { id: 'addText', label: 'نص جديد', icon: 'text', group: 'طبقة', key: 'T' },
  { id: 'forward', label: 'للأمام', icon: 'chevronUp', group: 'طبقة', key: 'Ctrl+]' },
  { id: 'back', label: 'للخلف', icon: 'chevronDown', group: 'طبقة', key: 'Ctrl+[' },
  { id: 'hide', label: 'إخفاء أو إظهار', icon: 'eye', group: 'طبقة' },
  { id: 'lock', label: 'قفل أو فتح', icon: 'lock', group: 'طبقة' },
  { id: 'select', label: 'أداة التحديد', icon: 'select', group: 'أدوات', key: 'V' },
  { id: 'hand', label: 'أداة تحريك المعاينة', icon: 'hand', group: 'أدوات', key: 'H' },
  { id: 'play', label: 'تشغيل أو إيقاف', icon: 'play', group: 'حركة', key: 'Space' },
  { id: 'prevFrame', label: 'الإطار السابق', icon: 'prev', group: 'حركة', key: ',' },
  { id: 'nextFrame', label: 'الإطار التالي', icon: 'next', group: 'حركة', key: '.' },
  { id: 'addAnim', label: 'إضافة حركة جاهزة', icon: 'star', group: 'حركة', key: 'A' },
  { id: 'animPane', label: 'جزء الحركات', icon: 'layers', group: 'حركة' },
  { id: 'addKey', label: 'إضافة مفتاح', icon: 'key', group: 'حركة', key: 'K' },
  { id: 'autoKey', label: 'التسجيل التلقائي للمفاتيح', icon: 'record', group: 'حركة' },
  { id: 'beat', label: 'علامة إيقاع', icon: 'drum', group: 'حركة', key: 'B' },
  { id: 'newFrame', label: 'إطار جديد', icon: 'film', group: 'حركة', key: 'N' },
  { id: 'tween', label: 'إطارات وسيطة', icon: 'film', group: 'حركة' },
  { id: 'onion', label: 'قشرة البصل', icon: 'onion', group: 'حركة', key: 'O' },
  { id: 'zoomIn', label: 'تكبير', icon: 'zoomIn', group: 'عرض', key: 'Ctrl+=' },
  { id: 'zoomOut', label: 'تصغير', icon: 'zoomOut', group: 'عرض', key: 'Ctrl+-' },
  { id: 'fit', label: 'ملاءمة الشاشة', icon: 'fit', group: 'عرض', key: 'Ctrl+0' },
  { id: 'zoom100', label: 'الحجم الفعلي 100%', icon: 'fit', group: 'عرض', key: 'Ctrl+1' },
  { id: 'timeline', label: 'إظهار الخط الزمني أو طيه', icon: 'timeline', group: 'عرض' },
  { id: 'theme', label: 'السمة الفاتحة أو الداكنة', icon: 'sun', group: 'عرض' },
  { id: 'guide', label: 'دليل الأدوات', icon: 'help', group: 'مساعدة', key: 'F1' },
  { id: 'modesGuide', label: 'دليل الأوضاع الثلاثة', icon: 'help', group: 'مساعدة' },
  { id: 'paste', label: 'لصق المفاتيح هنا', icon: 'import', group: 'تحرير' }
];

let custom = null;
function loadCustom() {
  if (custom) return custom;
  try { custom = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch { custom = {}; }
  return custom;
}
function saveCustom() { try { localStorage.setItem(STORE, JSON.stringify(custom)); } catch {} }

/** id → الاختصار الحالي ('' = بلا اختصار) */
export function keymap() {
  const c = loadCustom(), out = {};
  for (const a of ACTIONS) { const k = a.id in c ? c[a.id] : (a.key || ''); if (k) out[a.id] = k; }
  return out;
}
export function setKey(id, combo) {
  loadCustom();
  if (combo) for (const [other, k] of Object.entries(keymap())) if (k === combo && other !== id) custom[other] = ''; // اختصار واحد لكل أمر
  custom[id] = combo;
  saveCustom();
}
export function resetKeys() { custom = {}; saveCustom(); }

const CODES = { Comma: ',', Period: '.', Slash: '/', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backquote: '`', Backslash: '\\', Space: 'Space', NumpadAdd: '=', NumpadSubtract: '-' };
/** يحوّل ضغطة إلى نص مثل Ctrl+Shift+Z */
export function comboOf(e) {
  const c = e.code || '';
  let k = c.startsWith('Key') ? c.slice(3) : c.startsWith('Digit') ? c.slice(5) : c.startsWith('Numpad') && /\d$/.test(c) ? c.slice(-1) : CODES[c] || (e.key === ' ' ? 'Space' : e.key?.length === 1 ? e.key.toUpperCase() : e.key);
  if (!k || ['Control', 'Shift', 'Alt', 'Meta'].includes(k) || /^(Control|Shift|Alt|Meta)(Left|Right)$/.test(c)) return '';
  const mods = [(e.ctrlKey || e.metaKey) && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean);
  return [...mods, k].join('+');
}

// ——— تنفيذ الأوامر ———
function setTool(editor, id) { const ed = editor.ed; ed.tool = id; ed.emit('tool'); editor.stage.invalidate(); }
function zoomBy(st, f) { st.zoom = Math.max(0.2, Math.min(8, st.zoom * f)); st.invalidate(); st.ed?.emit?.('time'); }
const click = (editor, testid) => { const b = editor.el.querySelector(`[data-testid="${testid}"]`); if (!b) return false; b.click(); return true; };

/** يشغّل أداة من أدوات التبويبات (نفس أدوات الجوال) بما يناسب الواجهة الحالية */
export function runTabTool(editor, id) {
  const sh = editor.mobile;
  if (!sh) return false;
  for (const tab of TABS) {
    const t = sh.toolsFor(tab.id).find((x) => x.id === id);
    if (!t) continue;
    if (!t.iso) { t.run(sh); return true; }
    const m = uiMode();
    if (m === 'mobile') sh.enterIso(t);
    else if (m === 'tablet') editor.shells?.runTool(t);
    else editor.shells?.focusSecs(t);
    return true;
  }
  return false;
}

function stepFrame(editor, d) {
  const ed = editor.ed;
  if (hasFrames(ed.project)) goFrame(ed, ed.frameIndex + d);
  else ed.setTime(Math.max(0, Math.min(ed.project.duration, ed.time + d / ed.project.fps)));
}

const RUN = {
  async new(e) { await e.ed.saveNow(); e.destroy(); e.onExit(); nav.newProject?.(); },
  open: (e) => e.mobile?.openFile(),
  async save(e) { await e.ed.saveNow(); toast('حُفظ المشروع على هذا الجهاز'); },
  saveas: (e) => e.mobile?.saveAs(),
  import: (e) => e.library.importFiles(),
  importMine: (e) => openImportMine(e),
  export: (e) => { e.stop(); openExportDialog(e.ed); },
  send: (e) => { e.stop(); openExportDialog(e.ed); toast('صدّر ثم اضغط «أرسل إلى برنامج الفيديو»'); },
  async home(e) { await e.ed.saveNow(); e.destroy(); e.onExit(); },
  undo: (e) => e.ed.undo(),
  redo: (e) => e.ed.redo(),
  duplicate: (e) => { if (!e.ed.layer) return false; e.props.duplicate(e.ed.layer); },
  delete: (e) => { if (e.ed.selectedKey) return e.props.deleteSelectedKey(); if (!e.ed.layer) return false; e.props.remove(e.ed.layer); },
  copyKeys: (e) => { if (!e.ed.layer) return false; copyKeys(e.ed); },
  pasteKeys: (e) => { if (!e.ed.layer) return false; pasteKeys(e.ed); },
  paste: (e) => { if (!e.ed.layer) return toast('اختر طبقة أولًا'); pasteKeys(e.ed); },
  reverseKeys: (e) => { if (!e.ed.layer) return toast('اختر طبقة أولًا'); reverseKeys(e.ed); },
  shortcuts: () => openShortcuts(),
  settings: () => settingsDialog(),
  library: (e) => { if (uiMode() === 'laptop') { e.workspace.classList.toggle('lib-hidden'); requestAnimationFrame(() => e.stage.resize()); } else e.togglePanel('library'); },
  addText: (e) => { const c = libraryCreators.find((x) => x.testid === 'new-text'); c?.create(e.ed); },
  forward: (e) => { if (!e.ed.layer) return false; e.props.reorder(e.ed.layer, 1); },
  back: (e) => { if (!e.ed.layer) return false; e.props.reorder(e.ed.layer, -1); },
  hide: (e) => { const l = e.ed.layer; if (!l) return toast('اختر طبقة أولًا'); l.visible = !l.visible; e.ed.commit(); },
  lock: (e) => { const l = e.ed.layer; if (!l) return toast('اختر طبقة أولًا'); l.locked = !l.locked; e.ed.commit(); },
  select: (e) => setTool(e, 'select'),
  hand: (e) => setTool(e, 'hand'),
  play: (e) => e.togglePlay(),
  prevFrame: (e) => stepFrame(e, -1),
  nextFrame: (e) => stepFrame(e, 1),
  addAnim: (e) => runTabTool(e, 'anim-add'),
  animPane: (e) => runTabTool(e, 'anim-pane'),
  addKey: (e) => { const l = e.ed.layer; if (!l) return false; e.ed.keyAll(l); e.ed.commit(); toast('أُضيف مفتاح عند ' + e.ed.time.toFixed(2) + ' ث'); },
  autoKey: (e) => e.toggleAutoKey(),
  beat: (e) => { if (!click(e, 'beat')) return false; },
  newFrame: (e) => { if (!hasFrames(e.ed.project)) enableFrames(e.ed); else frameActions.add(e.ed); },
  tween: (e) => { if (!hasFrames(e.ed.project)) return toast('فعّل الإطارات أولًا'); e.shells?.focusSecs({ iso: { secs: ['frames'], layer: 'any' }, label: 'الإطارات الوسيطة' }, 'frames-tween'); },
  onion: (e) => frameActions.onion(e.ed),
  zoomIn: (e) => zoomBy(e.stage, 1.25),
  zoomOut: (e) => zoomBy(e.stage, 1 / 1.25),
  fit: (e) => { e.stage.fit(); e.ed.emit('time'); },
  zoom100: (e) => { const st = e.stage; st.computeView(); const k = st.view[0] / st.zoom; st.zoom = Math.max(0.2, Math.min(8, st.dpr / k)); st.invalidate(); e.ed.emit('time'); },
  timeline: (e) => { e.timeline.toggleCollapse(); requestAnimationFrame(() => e.stage.resize()); },
  theme: () => setStoredTheme(storedTheme() === 'light' ? 'dark' : 'light'),
  guide: () => (guideMod.openToolsGuide || guideMod.openModesGuide)(),
  modesGuide: () => openModesGuide()
};

/** ينفذ أمرًا. يعيد false إن لم يكن مناسبًا الآن (فتبقى الضغطة للمتصفح) */
export function runAction(editor, id) {
  const f = RUN[id];
  if (!f) return false;
  const r = f(editor);
  return r !== false;
}

// ——— صفحة الاختصارات ———
export function openShortcuts() {
  const body = h('div.keys-page', { 'data-testid': 'shortcuts' });
  const render = () => {
    clear(body);
    const km = keymap();
    body.append(h('p.muted', 'اضغط «تغيير» ثم اضغط المفتاح الجديد. Esc للإلغاء، وBackspace لإزالة الاختصار. الأسهم للتنقل زمنيًا، وDelete للحذف، ثابتة.'));
    let group = null, list = null;
    for (const a of ACTIONS) {
      if (a.group !== group) { group = a.group; list = h('div.keys-list'); body.append(h('h3.keys-group', group), list); }
      const kbd = h('kbd.keys-kbd', { 'data-testid': 'kbd-' + a.id }, km[a.id] || '—');
      const change = btn('pen', 'تغيير', () => capture(a, kbd), { testid: 'kchange-' + a.id });
      list.append(h('div.keys-row', h('span.keys-label', a.label), kbd, change));
    }
  };
  const capture = (a, kbd) => {
    kbd.textContent = 'اضغط المفتاح…';
    kbd.classList.add('wait');
    const on = (e) => {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      if (e.key === 'Escape') { done(); return render(); }
      if (e.key === 'Backspace' && !e.ctrlKey) { setKey(a.id, ''); done(); return render(); }
      const c = comboOf(e);
      if (!c) return;
      const clash = Object.entries(keymap()).find(([id, k]) => k === c && id !== a.id);
      setKey(a.id, c);
      if (clash) toast(`نُقل ${c} من «${ACTIONS.find((x) => x.id === clash[0]).label}»`);
      done(); render();
    };
    const done = () => window.removeEventListener('keydown', on, true);
    window.addEventListener('keydown', on, true);
  };
  render();
  modal('اختصارات لوحة المفاتيح', body, [
    { label: 'الافتراضي', icon: 'undo', testid: 'keys-reset', onClick: async () => { if (await confirmBox('الاختصارات', 'إرجاع كل الاختصارات إلى الافتراضي؟', 'إرجاع')) { resetKeys(); render(); } } }
  ], { wide: true });
}

// ——— معالج لوحة المفاتيح (قبل معالج المحرر) ———
editorPlugins.push((editor) => {
  const onKey = (e) => {
    if (e.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (document.querySelector('.modal-back, .menu-back')) return;
    if (!editor.el.isConnected) return;
    const c = comboOf(e);
    if (!c) return;
    const id = Object.entries(keymap()).find(([, k]) => k === c)?.[0];
    if (!id) return;
    // إن لم يناسب الأمر الآن تبقى الضغطة لمعالج المحرر أو المتصفح (مثل نسخ النص)
    if (runAction(editor, id)) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  window.addEventListener('keydown', onKey, true);
  editor.ed.on('destroy', () => window.removeEventListener('keydown', onKey, true));
});

