// دليل الأوضاع الثلاثة (ويُضاف إليه دليل الأدوات)
import { h, modal } from './dom.js';
import { icon } from './icons.js';

import { MODES, MODES_GUIDE } from '../guide/data.js';
export { MODES, MODES_GUIDE };

export function modesGuideEl() {
  const box = h('div.guide');
  for (const g of MODES_GUIDE) {
    const m = MODES.find((x) => x.id === g.mode);
    box.append(h('section.guide-sec',
      h('h3', { html: icon(m.icon, 20) + ` <span>الوضع ${MODES.indexOf(m) + 1}: ${m.title}</span>` }),
      h('p.muted', `${m.like} — ${m.when}`),
      g.intro ? h('p', g.intro) : '',
      h(g.intro ? 'ul' : 'ol', g.steps.map((s) => h('li', s)))));
  }
  return box;
}

export function openModesGuide() {
  modal('دليل الأوضاع الثلاثة', modesGuideEl(), [], { wide: true }).el.dataset.testid = 'modes-guide';
}

// ——— دليل الأدوات الكامل داخل البرنامج ———
import { TOOLS_GUIDE, INTERFACES, BASICS } from '../guide/data.js';
import { ACTIONS } from './actions.js';
import { keymap } from './keymap.js';

const PARTS = [['tools', 'الأدوات'], ['modes', 'الأوضاع'], ['ui', 'الواجهات'], ['keys', 'الاختصارات'], ['basics', 'أساسيات']];

export function toolsGuideEl(part = 'tools', q = '') {
  const box = h('div.guide');
  const match = (...t) => !q || t.join(' ').includes(q);
  if (part === 'tools') {
    for (const sec of TOOLS_GUIDE) {
      const items = sec.items.filter(([n, d]) => match(n, d, sec.title));
      if (!items.length) continue;
      box.append(h('section.guide-sec', { 'data-testid': 'guide-sec' },
        h('h3', { html: icon(sec.icon, 20) + ` <span>${sec.title}</span>` }),
        h('dl.guide-dl', items.flatMap(([n, d]) => [h('dt', n), h('dd', d)]))));
    }
    if (!box.children.length) box.append(h('p.muted', 'لا نتائج. جرّب كلمة أخرى.'));
  } else if (part === 'modes') box.append(modesGuideEl());
  else if (part === 'ui') {
    for (const u of INTERFACES) box.append(h('section.guide-sec', h('h3', `${u.title} — ${u.like}`), h('ul', u.points.map((p) => h('li', p)))));
  } else if (part === 'keys') {
    const km = keymap();
    let group = null, dl = null;
    for (const a of ACTIONS) {
      if (!km[a.id]) continue;
      if (a.group !== group) { group = a.group; dl = h('dl.guide-dl.guide-keys'); box.append(h('section.guide-sec', h('h3', group), dl)); }
      dl.append(h('dt', h('kbd.keys-kbd', km[a.id])), h('dd', a.label));
    }
    box.append(h('p.muted', 'الأسهم: إطار للأمام والخلف زمنيًا. المفتاح Delete: حذف الطبقة أو المفتاح. تُعدَّل الاختصارات من «تحرير ← اختصارات لوحة المفاتيح».'));
  } else box.append(h('ul.guide-basics', BASICS.map((b) => h('li', b))));
  return box;
}

export function openToolsGuide(part = 'tools') {
  let cur = part, q = '';
  const search = h('input.text.guide-search', { type: 'search', placeholder: 'ابحث عن أداة…', 'aria-label': 'بحث في الدليل', 'data-testid': 'guide-search',
    oninput: () => { q = search.value.trim(); if (q && cur !== 'tools') cur = 'tools'; draw(); } });
  const seg = h('div.seg.guide-parts');
  const body = h('div.guide-body');
  const draw = () => {
    seg.replaceChildren(...PARTS.map(([id, l]) => h('button', { type: 'button', 'aria-pressed': id === cur, 'data-testid': 'guide-' + id, onclick: () => { cur = id; draw(); } }, l)));
    body.replaceChildren(toolsGuideEl(cur, q));
  };
  draw();
  const files = h('div.guide-files',
    h('a.btn', { href: './دليل-لقطة.pdf', download: 'دليل-لقطة.pdf', 'data-testid': 'guide-pdf', html: icon('download', 18) + '<span>الدليل PDF</span>' }),
    h('a.btn', { href: './دليل-لقطة.docx', download: 'دليل-لقطة.docx', 'data-testid': 'guide-docx', html: icon('download', 18) + '<span>الدليل DOCX</span>' }));
  modal('دليل لقطة', h('div', search, seg, body, files), [], { wide: true }).el.dataset.testid = 'tools-guide';
}
