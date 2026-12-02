// يبني «دليل-لقطة» بصيغتي PDF وDOCX من محتوى الدليل نفسه داخل البرنامج (src/guide/data.js)
// التشغيل: node scripts/build-guide.mjs  ← يكتب public/دليل-لقطة.pdf و public/دليل-لقطة.docx
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';
import { MODES, MODES_GUIDE, INTERFACES, TOOLS_GUIDE, BASICS } from '../src/guide/data.js';
import { ACTIONS } from '../src/ui/actions.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const OUT = join(root, 'public');
const NAME = 'دليل-لقطة';
const URL_APP = 'https://shaari01.github.io/haraka/';
const today = '2026/11/28';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[A-Za-z][A-Za-z0-9+\/.:\-]*[A-Za-z0-9\/]/g, (m) => `<bdi>${m}</bdi>`);
const font = (w) => readFileSync(join(root, `node_modules/@fontsource/tajawal/files/tajawal-arabic-${w}-normal.woff2`)).toString('base64');
const fontLatin = (w) => readFileSync(join(root, `node_modules/@fontsource/tajawal/files/tajawal-latin-${w}-normal.woff2`)).toString('base64');

// ——— المحتوى بترتيب واحد للصيغتين ———
function sections() {
  const s = [];
  s.push({ h: 'ما هو «لقطة»؟', p: ['برنامج عربي لتحريك الصور والتصميمات والتراكيب الخطية، يعمل على الجوال والتابلت واللابتوب، وبلا إنترنت بعد أول فتح.', `الرابط: ${URL_APP}`] });
  s.push({ h: 'أساسيات', list: BASICS });
  s.push({ h: 'الأوضاع الثلاثة', p: ['عند إنشاء مشروع تختار الوضع الذي يناسب عملك، وكل الأدوات متاحة في كل الأوضاع.'],
    subs: MODES_GUIDE.map((g) => { const m = MODES.find((x) => x.id === g.mode); return { h: `الوضع ${MODES.indexOf(m) + 1}: ${m.title} (${m.like})`, p: [m.when, ...(g.intro ? [g.intro] : [])], list: g.steps, ordered: !g.intro }; }) });
  s.push({ h: 'الواجهات الثلاث', subs: INTERFACES.map((u) => ({ h: `${u.title} — ${u.like}`, list: u.points })) });
  s.push({ h: 'دليل الأدوات', p: ['الأدوات مرتبة بحسب التبويبات، وهي نفسها في الجوال والتابلت واللابتوب.'], subs: TOOLS_GUIDE.map((t) => ({ h: t.title, defs: t.items })) });
  const groups = [];
  for (const a of ACTIONS) { if (!a.key) continue; let g = groups.find((x) => x.h === a.group); if (!g) groups.push(g = { h: a.group, defs: [] }); g.defs.push([a.key, a.label]); }
  s.push({ h: 'اختصارات لوحة المفاتيح (الافتراضية)', p: ['تُعدَّل من «تحرير ← اختصارات لوحة المفاتيح» (Ctrl+/). وتعمل ولوحة المفاتيح على العربية. الأسهم للتنقل زمنيًا، وDelete للحذف.'], subs: groups, keys: true });
  return s;
}

// ——— HTML ← PDF ———
function html() {
  const defs = (d, keys) => `<dl class="${keys ? 'keys' : ''}">${d.map(([n, v]) => `<dt>${keys ? `<kbd>${esc(n)}</kbd>` : esc(n)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
  const block = (x, lvl, keys) => `<section><h${lvl}>${esc(x.h)}</h${lvl}>${(x.p || []).map((p) => `<p>${esc(p)}</p>`).join('')}${x.list ? `<${x.ordered ? 'ol' : 'ul'}>${x.list.map((l) => `<li>${esc(l)}</li>`).join('')}</${x.ordered ? 'ol' : 'ul'}>` : ''}${x.defs ? defs(x.defs, keys) : ''}${(x.subs || []).map((y) => block(y, lvl + 1, x.keys)).join('')}</section>`;
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${NAME}</title><style>
@font-face{font-family:T;font-weight:400;src:url(data:font/woff2;base64,${font(400)}) format('woff2')}
@font-face{font-family:T;font-weight:700;src:url(data:font/woff2;base64,${font(700)}) format('woff2')}
@font-face{font-family:T;font-weight:400;src:url(data:font/woff2;base64,${fontLatin(400)}) format('woff2');unicode-range:U+0000-00FF}
@font-face{font-family:T;font-weight:700;src:url(data:font/woff2;base64,${fontLatin(700)}) format('woff2');unicode-range:U+0000-00FF}
@page{size:A4;margin:16mm 15mm}
body{font-family:T,sans-serif;font-size:11.5pt;line-height:1.75;color:#1d1d1d}
.cover{height:250mm;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;page-break-after:always}
.cover h1{font-size:40pt;color:#8E4BA6;margin:0}.cover p{font-size:14pt;color:#555;margin:6px}
.bar{width:60mm;height:4px;background:#C98BD9;border-radius:2px;margin:14px auto}
h2{font-size:19pt;color:#8E4BA6;border-bottom:2px solid #E3B8EE;padding-bottom:3px;margin:22px 0 8px;page-break-after:avoid}
h3{font-size:14pt;color:#5a2d6b;margin:16px 0 4px;page-break-after:avoid}
h4{font-size:12.5pt;margin:12px 0 4px;page-break-after:avoid}
section>section{page-break-inside:auto}
dl{display:grid;grid-template-columns:38mm 1fr;gap:3px 12px;margin:4px 0}
dl.keys{grid-template-columns:34mm 1fr}
dt{font-weight:700}dd{margin:0;color:#333}
dt,dd{page-break-inside:avoid}
kbd{direction:ltr;unicode-bidi:isolate;display:inline-block;font-family:T,monospace;border:1px solid #bbb;border-radius:4px;padding:0 6px;background:#f4f4f4;font-size:10.5pt}
li{margin:2px 0}p{margin:4px 0}
</style></head><body>
<div class="cover"><h1>دليل لقطة</h1><div class="bar"></div><p>برنامج الصور المتحركة</p><p>الأوضاع الثلاثة، والواجهات الثلاث، وكل الأدوات والاختصارات</p><p style="margin-top:30px;font-size:11pt">${today} · ${URL_APP}</p></div>
${sections().map((x) => block(x, 2)).join('')}
</body></html>`;
}

async function buildPdf() {
  const { chromium } = require('playwright');
  const b = await chromium.launch();
  const page = await b.newPage();
  await page.setContent(html(), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const pdf = await page.pdf({ format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: '<div style="width:100%;text-align:center;font-size:9px;color:#888"><span class="pageNumber"></span> / <span class="totalPages"></span></div>', margin: { top: '16mm', bottom: '18mm', left: '15mm', right: '15mm' } });
  await b.close();
  writeFileSync(join(OUT, NAME + '.pdf'), pdf);
}

// ——— DOCX ———
async function buildDocx() {
  const d = await import('docx');
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell, WidthType, BorderStyle, PageBreak } = d;
  const FONT = 'Arial';
  const run = (text, o = {}) => new TextRun({ text, rightToLeft: true, font: { name: FONT, cs: FONT }, size: o.size || 23, sizeComplexScript: o.size || 23, bold: o.bold, boldComplexScript: o.bold, color: o.color });
  const para = (text, o = {}) => new Paragraph({ bidirectional: true, alignment: o.center ? AlignmentType.CENTER : AlignmentType.RIGHT, spacing: { after: 80, line: 320 }, heading: o.heading, bullet: o.bullet ? { level: 0 } : undefined, numbering: o.num ? { reference: 'num', level: 0, instance: o.num } : undefined, children: [run(text, o)] });
  const HEAD = { 2: [HeadingLevel.HEADING_1, 34, '8E4BA6'], 3: [HeadingLevel.HEADING_2, 28, '5A2D6B'], 4: [HeadingLevel.HEADING_3, 25, '333333'] };
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const line = { style: BorderStyle.SINGLE, size: 2, color: 'E3B8EE' };
  let numInst = 0;
  const out = [];
  const defsTable = (defs) => new Table({ visuallyRightToLeft: true, width: { size: 100, type: WidthType.PERCENTAGE },
    borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: line, insideVertical: none },
    rows: defs.map(([n, v]) => new TableRow({ children: [
      new TableCell({ width: { size: 27, type: WidthType.PERCENTAGE }, children: [para(n, { bold: true })] }),
      new TableCell({ width: { size: 73, type: WidthType.PERCENTAGE }, children: [para(v)] })] })) });
  const block = (x, lvl) => {
    const [hl, size, color] = HEAD[Math.min(lvl, 4)];
    out.push(para(x.h, { heading: hl, size, color, bold: true }));
    for (const p of x.p || []) out.push(para(p));
    if (x.list) { const inst = ++numInst; for (const l of x.list) out.push(x.ordered ? para(l, { num: inst }) : para(l, { bullet: true })); }
    if (x.defs) out.push(defsTable(x.defs), para(''));
    for (const y of x.subs || []) block(y, lvl + 1);
  };
  out.push(para('', {}), para('', {}), para('', {}), para('دليل لقطة', { center: true, size: 72, bold: true, color: '8E4BA6' }), para('برنامج الصور المتحركة', { center: true, size: 30 }),
    para('الأوضاع الثلاثة، والواجهات الثلاث، وكل الأدوات والاختصارات', { center: true, size: 26, color: '555555' }), para(`${today} · ${URL_APP}`, { center: true, size: 22, color: '777777' }),
    new Paragraph({ children: [new PageBreak()] }));
  for (const x of sections()) block(x, 2);
  const doc = new Document({
    creator: 'لقطة', title: 'دليل لقطة', description: 'دليل برنامج لقطة',
    styles: { default: { document: { run: { font: { name: FONT, cs: FONT }, rightToLeft: true } } } },
    numbering: { config: [{ reference: 'num', levels: [{ level: 0, format: 'decimal', text: '%1.', alignment: AlignmentType.RIGHT, style: { paragraph: { indent: { right: 400, hanging: 300 } } } }] }] },
    sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } } }, children: out }]
  });
  writeFileSync(join(OUT, NAME + '.docx'), await Packer.toBuffer(doc));
}

await buildPdf();
await buildDocx();
console.log('كُتب', NAME + '.pdf', 'و', NAME + '.docx', 'في public/');
