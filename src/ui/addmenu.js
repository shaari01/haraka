// زر الإضافة والإدراج (تعديلات 4 ديسمبر العامة): ثلاث أيقونات فقط
// ملف = مدير الملفات بكل الصيغ، استوديو = معرض الجوال (أحدث الصور والفيديو)، مكتبتي = مكتبة المشروع ومجموعتي
import { h } from './dom.js';
import { icon } from './icons.js';
import { pickFiles } from './dom.js';

export function addMenu(editor, anchor, onLib) {
  document.querySelector('.add-back')?.remove();
  const back = h('div.menu-back.add-back');
  const go = (fn) => () => { back.remove(); fn(); };
  const item = (ic, label, testid, fn) => h('button.btn.icon-only.add-item', { type: 'button', title: label, 'aria-label': label, 'data-testid': testid, onclick: go(fn), html: icon(ic, 20) });
  const lib = editor.library;
  const box = h('div.menu.add-menu', { role: 'menu', 'data-testid': 'add-menu' },
    item('folder', 'ملف', 'add-file', () => lib.importFiles()),
    item('studio', 'استوديو', 'add-studio', async () => { const f = await pickFiles('image/*,video/*', true); if (f.length) lib.importFiles(f); }),
    item('library', 'مكتبتي', 'add-lib', onLib || (() => { if (!lib.el?.classList.contains('open')) editor.togglePanel('library'); })));
  back.append(box);
  back.addEventListener('pointerdown', (e) => { if (e.target === back) back.remove(); });
  document.body.append(back);
  const r = anchor.getBoundingClientRect();
  const bw = box.offsetWidth, bh = box.offsetHeight;
  box.style.left = Math.min(innerWidth - bw - 8, Math.max(8, r.left + r.width / 2 - bw / 2)) + 'px';
  box.style.top = (r.bottom + bh + 6 > innerHeight - 8 ? Math.max(8, r.top - bh - 6) : r.bottom + 6) + 'px';
  return back;
}
