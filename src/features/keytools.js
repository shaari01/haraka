// المرحلة 5 (الوضع 3): عكس المفاتيح، ونسخها ولصقها بين الطبقات
import { h, btn, toast } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { propSections } from '../ui/props.js';
import { tabTools } from '../ui/mobile.js';
import { editorPlugins } from '../ui/editor.js';

let clipboard = null; // {tracks: {prop: [keys]}, t0}

const allKeys = (l) => Object.values(l.tracks || {}).flat();

export function copyKeys(ed) {
  const l = ed.layer;
  if (!l || !allKeys(l).length) { toast('لا مفاتيح على هذه الطبقة لنسخها'); return false; }
  const t0 = Math.min(...allKeys(l).map((k) => k.t));
  clipboard = { tracks: JSON.parse(JSON.stringify(l.tracks)), t0 };
  toast(`نُسخت ${allKeys(l).length} مفاتيح`);
  return true;
}

/** يلصق المفاتيح على الطبقة المختارة بحيث يبدأ أولها عند المؤشر الزمني */
export function pasteKeys(ed) {
  const l = ed.layer;
  if (!clipboard) { toast('انسخ مفاتيح أولًا'); return false; }
  if (!l) { toast('اختر طبقة أولًا'); return false; }
  const lt = ed.localTime(l);
  const dt = lt - clipboard.t0;
  for (const [p, keys] of Object.entries(clipboard.tracks)) {
    const moved = keys.map((k) => ({ ...JSON.parse(JSON.stringify(k)), t: Math.max(0, k.t + dt) }));
    const span = [Math.min(...moved.map((k) => k.t)), Math.max(...moved.map((k) => k.t))];
    const old = (l.tracks[p] || []).filter((k) => k.t < span[0] - 1e-4 || k.t > span[1] + 1e-4);
    l.tracks[p] = [...old, ...moved].sort((a, b) => a.t - b.t);
  }
  ed.commit();
  toast('لُصقت المفاتيح عند المؤشر');
  return true;
}

/** يعكس المفاتيح زمنيًا: الحركة تُعرض من آخرها إلى أولها في المدة نفسها */
export function reverseKeys(ed) {
  const l = ed.layer;
  const keys = l ? allKeys(l) : [];
  if (keys.length < 2) { toast('تحتاج مفتاحين على الأقل لعكسهما'); return false; }
  const a = Math.min(...keys.map((k) => k.t)), b = Math.max(...keys.map((k) => k.t));
  for (const p of Object.keys(l.tracks)) {
    const tr = l.tracks[p];
    // منحنى السرعة بين مفتاحين محفوظ في المفتاح الأول من الزوج، فينتقل مع العكس إلى المفتاح السابق
    const flip = { easeIn: 'easeOut', easeOut: 'easeIn' };
    const eases = tr.map((k) => flip[k.ease] || k.ease);
    l.tracks[p] = tr.map((k, i) => ({ ...k, t: a + b - k.t, ease: eases[i - 1] })).reverse().map((k) => { if (k.ease === undefined) delete k.ease; return k; });
  }
  ed.commit();
  toast('عُكست المفاتيح');
  return true;
}

propSections.push((ed, layer) => h('section.sec', { dataset: { sec: 'keytools' } }, h('h3', icon('key', 18), ' المفاتيح'),
  h('div.btn-row',
    btn('copy', 'نسخ المفاتيح', () => copyKeys(ed), { testid: 'keys-copy' }),
    btn('import', 'لصق عند المؤشر', () => pasteKeys(ed), { testid: 'keys-paste' }),
    btn('loop', 'عكس المفاتيح', () => reverseKeys(ed), { testid: 'keys-reverse' }))));

tabTools.push(
  { tab: 'keys', id: 'keys-copy', icon: 'copy', label: 'نسخ المفاتيح', run: (sh) => copyKeys(sh.ed) },
  { tab: 'keys', id: 'keys-paste', icon: 'import', label: 'لصق المفاتيح', run: (sh) => pasteKeys(sh.ed) },
  { tab: 'keys', id: 'keys-reverse', icon: 'loop', label: 'عكس المفاتيح', run: (sh) => reverseKeys(sh.ed) }
);

// اختصارات: Ctrl+C / Ctrl+V للمفاتيح حين لا يكون التركيز في حقل
editorPlugins.push((editor) => {
  editor.ed.on('key', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey) return;
    const k = e.key.toLowerCase();
    if (k === 'c' && editor.ed.layer && allKeys(editor.ed.layer).length) { e.preventDefault(); copyKeys(editor.ed); }
    else if (k === 'v' && clipboard) { e.preventDefault(); pasteKeys(editor.ed); }
  });
});
