// الشاشة الرئيسية: قائمة المشاريع وإنشاء مشروع جديد
import { h, btn, clear, modal, confirmBox, toast } from './dom.js';
import { icon } from './icons.js';
import { listProjects, saveProject, deleteProject, loadProject } from '../storage/db.js';
import { createProject, SIZE_PRESETS, migrate } from '../core/project.js';
import { MODES, openModesGuide, openToolsGuide } from './guide.js';
import { storedUi, setStoredUi, storedTheme, setStoredTheme, isMobile } from './uimode.js';
import { importProjectFile } from '../storage/package.js';
import { pickFiles } from './dom.js';
import { gesturesOn, setGestures } from './mobile.js';
import { aiSettingsSection } from '../features/ai.js';

export const homeExtras = []; // أزرار إضافية في الشاشة الرئيسية (مثل الأمثلة)

export async function renderHome(root, { open }) {
  clear(root);
  const mob = isMobile();
  const tid = (id) => (mob ? 'desk-' + id : id); // على الجوال تحمل القائمة الأولى المعرّفات نفسها
  const grid = h('div.projects', { 'data-testid': 'projects' });
  const head = h('header.home-head',
    h('div.brand', h('img', { src: 'icons/icon-192.png', alt: '', width: 56, height: 56 }), h('div', h('h1', 'لقطة'), h('p', 'حرّك تصميماتك وصورك وتراكيبك الخطية'))),
    h('div.home-actions',
      btn('plus', 'مشروع جديد', () => newProjectDialog(open), { cls: 'primary big', testid: tid('new-project') }),
      btn('folder', 'فتح ملف', () => openFile(open), { testid: tid('open-file'), title: 'افتح ملف مشروع .haraka من الجهاز' }),
      btn('settings', 'الإعدادات', () => settingsDialog(), { testid: tid('settings') }),
      btn('book', 'دليل الأوضاع الثلاثة', () => openModesGuide(), { testid: tid('open-modes-guide') }),
      btn('help', 'دليل الأدوات', () => openToolsGuide(), { testid: tid('open-tools-guide') }),
      ...homeExtras.map((x) => btn(x.icon, x.label, () => x.onClick(open), { cls: x.cls || '', testid: x.testid }))
    )
  );
  // الجوال: الشاشة الأولى قائمة «كلمة» (أيقونة وكلمة) ثم بطاقات المشاريع
  const startList = h('nav.start-list', { 'data-testid': 'start-list' },
    ...[['plus__FilePlus', 'جديد', () => newProjectDialog(open), mob ? 'new-project' : 'start-new'], ['folder', 'فتح', () => openFile(open), mob ? 'open-file' : 'start-open'], ['settings', 'إعدادات', () => settingsDialog(), mob ? 'settings' : 'start-settings'], ['power', 'إنهاء', () => { try { window.close(); } catch {} history.back(); }, 'start-quit']]
      .map(([ic, l, fn, id]) => h('button.start-row', { type: 'button', 'data-testid': id, onclick: fn, html: icon(ic, 22) + `<span>${l}</span>` })));
  root.append(h('div.home', head, startList, h('h2.section-title', 'مشاريعي'), grid, installHint()));
  const list = await listProjects();
  if (!list.length) {
    grid.append(h('div.empty.big', h('p', 'لا توجد مشاريع بعد.'), h('p.muted', 'اضغط «مشروع جديد» واختر المقاس، ثم استورد صورة وحرّكها بمفتاحين.')));
  }
  // المشاريع السابقة (تعديلات 4 ديسمبر العامة): بطاقات أصغر، المثبّتة أولًا، وثلاث أيقونات فقط: تثبيت، فتح، حذف
  const pins = getPins();
  const sorted = [...list].sort((x, y) => (pins.includes(y.id) ? 1 : 0) - (pins.includes(x.id) ? 1 : 0));
  const act = (ic, label, testid, fn, on) => h('button.btn.pc-act' + (on ? '.on' : ''), { type: 'button', title: label, 'aria-label': label, 'data-testid': testid, onclick: (e) => { e.stopPropagation(); fn(); }, html: icon(ic, 16) });
  for (const p of sorted) {
    const pinned = pins.includes(p.id);
    const openP = () => open(migrate(p));
    const card = h('div.project-card' + (pinned ? '.pinned' : ''), { dataset: { testid: 'project-card' } },
      h('button.project-open', { type: 'button', onclick: openP, 'aria-label': 'فتح ' + p.name },
        h('div.project-thumb', { style: { aspectRatio: `${p.width}/${p.height}` } }, p.thumb ? h('img', { src: p.thumb, alt: '' }) : h('span', { html: icon('image', 28) })),
        h('strong', p.name)
      ),
      h('div.pc-acts',
        act('pin', 'تثبيت', 'pc-pin', () => { setPins(pinned ? pins.filter((x) => x !== p.id) : [p.id, ...pins]); renderHome(root, { open }); }, pinned),
        act('open', 'فتح', 'pc-open', openP),
        act('trash', 'حذف', 'pc-del', async () => { if (await confirmBox('حذف المشروع', `حذف «${p.name}» نهائيًا؟`, 'حذف')) { await deleteProject(p); setPins(pins.filter((x) => x !== p.id)); renderHome(root, { open }); } }))
    );
    grid.append(card);
  }
}

const PINS = 'haraka.pinnedProjects';
function getPins() { try { return JSON.parse(localStorage.getItem(PINS) || '[]'); } catch { return []; } }
function setPins(v) { try { localStorage.setItem(PINS, JSON.stringify(v)); } catch {} }

export function newProjectDialog(open) {
  const st = { mode: 'presets', preset: '9:16', fps: 30, duration: 5, transparent: false, bg: '#ffffff', name: 'مشروع ' + new Date().toLocaleDateString('ar') };
  const pick = (box, attr, v) => { for (const x of box.children) x.setAttribute('aria-pressed', x.dataset[attr] === v); };
  const modes = h('div.mode-grid', MODES.map((m) => h('button.mode-opt', { type: 'button', 'aria-pressed': m.id === st.mode, dataset: { mode: m.id }, onclick: () => { st.mode = m.id; pick(modes, 'mode', m.id); } },
    h('span.mode-ic', { html: icon(m.icon, 22) }), h('strong', m.title), h('small', m.like), h('small.muted', m.when))));
  const cw = h('input.num', { type: 'number', min: 64, max: 4096, value: 1080, 'aria-label': 'العرض' });
  const ch = h('input.num', { type: 'number', min: 64, max: 4096, value: 1080, 'aria-label': 'الارتفاع' });
  const custom = h('div.row.custom-size', { hidden: true }, h('label.field', h('span', 'العرض'), cw), h('label.field', h('span', 'الارتفاع'), ch));
  const opts = [...SIZE_PRESETS.filter((x) => x.id !== '4:5'), { id: 'custom', label: 'مخصص', w: 1, h: 1 }];
  const sizes = h('div.size-grid', opts.map((s) => h('button.size-opt', { type: 'button', 'aria-pressed': s.id === st.preset, dataset: { size: s.id }, onclick: () => {
    st.preset = s.id; pick(sizes, 'size', s.id); custom.hidden = s.id !== 'custom';
  } }, h('span.size-box', { style: { aspectRatio: s.id === 'custom' ? '3/4' : `${s.w}/${s.h}`, borderStyle: s.id === 'custom' ? 'dashed' : '' } }), h('span', s.label), s.id === 'custom' ? '' : h('small', `${s.w}×${s.h}`))));
  const bgColor = h('input.color', { type: 'color', value: st.bg, 'aria-label': 'لون الخلفية', oninput: () => { st.bg = bgColor.value; } });
  const bgSeg = h('div.seg', [['color', 'لون'], ['transparent', 'شفافة']].map(([id, l]) => h('button', { type: 'button', 'aria-pressed': id === 'color', dataset: { bg: id }, onclick: () => { st.transparent = id === 'transparent'; pick(bgSeg, 'bg', id); bgColor.hidden = st.transparent; } }, l)));
  const fps = h('div.seg', [24, 30, 60].map((f) => h('button', { type: 'button', 'aria-pressed': f === st.fps, onclick: (e) => { st.fps = f; for (const x of fps.children) x.setAttribute('aria-pressed', x === e.currentTarget); } }, `${f}`)));
  const dur = h('input.num', { type: 'number', min: 1, max: 600, step: 0.5, value: st.duration, 'aria-label': 'المدة بالثواني' });
  const name = h('input.text', { value: st.name, 'aria-label': 'اسم المشروع' });
  modal('مشروع جديد', h('div.new-project',
    h('p.field-label', 'أي وضع؟ (يمكن الجمع بينها لاحقًا)'), modes,
    h('p.field-label', 'المقاس'), sizes, custom,
    h('p.field-label', 'الخلفية'), h('div.row', bgSeg, bgColor),
    h('label.field', h('span', 'الاسم'), name),
    h('div.row', h('div.grow', h('p.field-label', 'الإطارات في الثانية'), fps), h('label.field', h('span', 'المدة (ث)'), dur))
  ), [
    { label: 'إنشاء', icon: 'check', primary: true, testid: 'create-project', onClick: async (close) => {
      const size = st.preset === 'custom' ? { width: Math.max(64, Math.min(4096, +cw.value || 1080)), height: Math.max(64, Math.min(4096, +ch.value || 1080)) } : {};
      const p = createProject({ preset: st.preset, ...size, mode: st.mode, background: st.transparent ? null : st.bg, fps: st.fps, duration: Math.max(1, +dur.value || 5), name: name.value || st.name });
      await saveProject(p);
      close();
      open(p);
    } }
  ], { wide: true });
}

async function openFile(open) {
  const [f] = await pickFiles('.haraka,.zip,application/zip', false);
  if (!f) return;
  try { open(await importProjectFile(f)); } catch (e) { toast(e.message || 'تعذر فتح الملف', 'error'); }
}

export function settingsDialog() {
  const ui = storedUi(), th = storedTheme();
  const seg = (items, cur, attr, on) => {
    const box = h('div.seg', items.map(([id, l]) => h('button', { type: 'button', 'aria-pressed': id === cur, dataset: { [attr]: id }, onclick: () => { for (const x of box.children) x.setAttribute('aria-pressed', x.dataset[attr] === id); on(id); } }, l)));
    return box;
  };
  modal('الإعدادات', h('div',
    h('p.field-label', 'الواجهة'),
    seg([['auto', 'تلقائي'], ['mobile', 'جوال'], ['tablet', 'تابلت'], ['laptop', 'لابتوب']], ui, 'ui', (v) => setStoredUi(v)),
    h('p.field-label', 'السمة'),
    seg([['dark', 'داكنة'], ['light', 'فاتحة']], th, 'theme', (v) => setStoredTheme(v)),
    h('p.field-label', 'الإيماءات'),
    seg([['on', '✓'], ['off', '✕']], gesturesOn() ? 'on' : 'off', 'gest', (v) => setGestures(v === 'on')),
    aiSettingsSection(),
    isMobile() ? h('div.row', btn('help', 'دليل', () => openToolsGuide(), { testid: 'open-tools-guide' }), btn('book', 'الأوضاع', () => openModesGuide(), { testid: 'open-modes-guide' })) : ''
  )).el.dataset.testid = 'settings-dialog';
}

function installHint() {
  const standalone = matchMedia('(display-mode: standalone)').matches;
  if (standalone) return '';
  const box = h('div.install-hint');
  const show = () => {
    clear(box);
    if (window.__installPrompt) {
      box.append(btn('import', 'ثبّت لقطة على هذا الجهاز', async () => {
        window.__installPrompt.prompt();
        await window.__installPrompt.userChoice;
        window.__installPrompt = null; show();
      }, { cls: 'primary', testid: 'install' }));
    } else {
      box.append(h('p.muted', 'للتثبيت: من قائمة المتصفح ⋮ اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». يعمل بعدها بلا إنترنت.'));
    }
  };
  window.addEventListener('nabd-install-ready', show);
  show();
  return box;
}
export { loadProject };
