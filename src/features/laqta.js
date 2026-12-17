// الرسالة 4 لـ«لقطة»: تبويبا «تحويل» (الحجم غير المتناسق، والهرس، والقلب، والتشويه الحي، و2.5D) و«تحوّل» (التفكك والتجميع والتحوّل والسلسلة).
// كل قيمة خاصية عادية قابلة للتحريك: الشريط يغيّرها، و◆ يضع مفتاحًا عند الزمن الحالي.
import { h, btn, toast, menu } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { tabTools, tabPanels, ctxItems } from '../ui/mobile.js';
import { propSections } from '../ui/props.js';
import { evalLayer } from '../core/project.js';
import { deformSupported } from '../core/fx3d.js';
import { chain, addAnim } from './ppt.js';

const L = (sh) => sh.ed.layer;
const setField = (sh, k, v) => { const l = L(sh); if (!l) return; l[k] = v; sh.ed.commit(); };
const fieldIs = (k, v, def) => (sh) => (L(sh)?.[k] || def) === v;
const flip = (k) => (sh) => { const l = L(sh); if (!l) return; const ed = sh.ed; ed.setProp(l, k, -(evalLayer(l, ed.time)[k] ?? 1)); ed.commit(); };
const preset = (kind, effect, label) => (sh) => { const l = L(sh); if (!l) return; sh.ed.tryChange(label, (E) => addAnim(E, l.id, kind, effect), { group: 'laqta-preset' }); };
const warn3d = () => { if (!deformSupported()) toast('WebGL غير متاح على هذا الجهاز', 'error'); };

tabTools.push(
  // ——— تحويل ———
  { tab: 'shape', id: 'size', iso: { secs: ['transform', 'shape'] }, icon: 'scaleX', label: 'حجم', cmds: [
    { icon: 'fit', label: 'حجم', prop: 'scale', min: 1, max: 400 },
    { icon: 'scaleX__MoveHorizontal', label: 'عرض', prop: 'scaleX', min: -300, max: 300 },
    { icon: 'scaleY', label: 'طول', prop: 'scaleY', min: -300, max: 300 },
    { icon: 'flipY', label: 'أفقي', id: 'flipH', run: flip('scaleX') },
    { icon: 'flipX', label: 'رأسي', id: 'flipV', run: flip('scaleY') },
    { icon: 'squash', label: 'هرس', id: 'squash', run: preset('emphasis', 'squash', 'هرس') }
  ] },
  { tab: 'shape', id: 'skew', iso: { secs: ['transform'] }, icon: 'skew', label: 'ميل', cmds: [
    { icon: 'skew', label: 'ميل', prop: 'skewX' },
    { icon: 'rotate', label: 'دوران', prop: 'rotation', min: -360, max: 360 }
  ] },
  { tab: 'shape', id: 'warp', iso: { secs: ['warp'] }, icon: 'ripple', label: 'تشويه', cmds: [
    { icon: 'ripple__Waves', label: 'تموج', prop: 'ripple' },
    { icon: 'twirl', label: 'دوامة', prop: 'twirl', min: -360, max: 360 },
    { icon: 'bulge', label: 'انتفاخ', prop: 'bulge' }
  ] },
  { tab: 'shape', id: 'd3', iso: { secs: ['d3'] }, icon: 'cube__Rotate3d', label: 'أبعاد', cmds: [
    { icon: 'flipX', label: 'X', prop: 'rotX', min: -180, max: 180 },
    { icon: 'flipY', label: 'Y', prop: 'rotY', min: -180, max: 180 },
    { icon: 'persp', label: 'منظور', prop: 'persp' },
    { icon: 'door', label: 'باب', id: 'swing', run: preset('d3', 'swing', 'باب') },
    { icon: 'flipX__FlipHorizontal2', label: 'قلب', id: 'flipAnim', run: preset('d3', 'flipX__FlipHorizontal2', 'قلب') }
  ] },
  { tab: 'shape', id: 'wrap', iso: { secs: ['d3'] }, icon: 'cylinder', label: 'لف', cmds: () => [
    { icon: 'wrap', label: 'لف', prop: 'wrap' },
    { icon: 'spin', label: 'دوران', prop: 'spin', min: -720, max: 720 },
    { icon: 'cylinder', label: 'أسطوانة', id: 'cyl', run: (sh) => { warn3d(); setField(sh, 'wrapShape', 'cylinder'); }, isActive: fieldIs('wrapShape', 'cylinder', 'cylinder') },
    { icon: 'sphere', label: 'كرة', id: 'sphere', run: (sh) => { warn3d(); setField(sh, 'wrapShape', 'sphere'); }, isActive: fieldIs('wrapShape', 'sphere', 'cylinder') },
    { icon: 'egg', label: 'بيضة', id: 'egg', run: (sh) => { warn3d(); setField(sh, 'wrapShape', 'egg'); }, isActive: fieldIs('wrapShape', 'egg', 'cylinder') },
    { icon: 'replay', label: '360', id: 'spin360', run: preset('d3', 'cyl', 'أسطوانة') }
  ] },
  // ——— تحوّل ———
  { tab: 'magic', id: 'break', iso: { secs: ['break'] }, icon: 'shatter', label: 'تفكك', cmds: [
    { icon: 'shatter', label: 'تفكك', prop: 'dissolve' },
    { icon: 'shatter', label: 'زجاج', id: 'glass', run: (sh) => setField(sh, 'breakStyle', 'glass'), isActive: fieldIs('breakStyle', 'glass', 'glass') },
    { icon: 'dust', label: 'غبار', id: 'dust', run: (sh) => setField(sh, 'breakStyle', 'dust'), isActive: fieldIs('breakStyle', 'dust', 'glass') },
    { icon: 'fireworks', label: 'ألعاب', id: 'fireworks', run: (sh) => setField(sh, 'breakStyle', 'fireworks'), isActive: fieldIs('breakStyle', 'fireworks', 'glass') },
    { icon: 'assemble', label: 'تجميع', id: 'assemble', run: preset('shatter', 'assemble', 'تجميع') }
  ] },
  { tab: 'magic', id: 'morph', iso: { secs: ['break'] }, icon: 'morph', label: 'تحوّل', cmds: [
    { icon: 'morph', label: 'تحوّل', prop: 'morph' },
    { icon: 'layers__morph', label: 'إلى', id: 'target', run: (sh) => pickTarget(sh) },
    // الشكل: الحروف تنساب بحوافها إلى الهدف (رسالة 2 ديسمبر). الجزيئات: النقاط تطير من شكل إلى شكل
    { icon: 'shapes', label: 'شكل', id: 'mshape', run: (sh) => setField(sh, 'morphStyle', 'shape'), isActive: fieldIs('morphStyle', 'shape', 'shape') },
    { icon: 'sparkle__particles', label: 'جزيئات', id: 'mparticles', run: (sh) => { warn3d(); setField(sh, 'morphStyle', 'particles'); }, isActive: fieldIs('morphStyle', 'particles', 'shape') }
  ] },
  { tab: 'magic', id: 'chain', icon: 'chain', label: 'سلسلة', run: (sh) => chain(sh.ed) },
  { tab: 'magic', id: 'corner', icon: 'corner', label: 'زاوية', run: (sh) => preset('entrance', 'corner', 'زاوية')(sh) }
);

/** هدف التحوّل: عنصر آخر في المشهد (يُخفى ليظهر من خلال التحوّل) */
function pickTarget(sh) {
  const ed = sh.ed, l = L(sh);
  if (!l) return;
  const others = ed.project.layers.filter((x) => x.id !== l.id && !x.isCamera);
  if (!others.length) return toast('أضف عنصرًا ثانيًا');
  const set = (x) => { l.morphTo = x.id; x.hidden = true; ed.commit(); toast('← ' + x.name); };
  if (others.length === 1) return set(others[0]);
  const anchor = document.querySelector('[data-testid=cmd-target]') || document.body;
  menu(anchor, others.slice().reverse().map((x) => ({ icon: 'morph', label: x.name, testid: 'morph-pick', onClick: () => set(x) })));
}

// شريط الإطارات يحل محل شريط الطبقات في تبويب «إطارات»
for (const p of tabPanels) if (p.tab === 'frames') p.replacesLayers = true;

// قائمة السياق لأداة المسار
ctxItems.path = (sh) => [{ id: 'path-clear', icon: 'trash', label: 'مسح', run: () => { const l = L(sh); if (l?.motionPath) { delete l.motionPath; sh.ed.commit(); } } }];
ctxItems.draw = () => [];

// التابلت واللابتوب: الأقسام نفسها في لوحة الخصائص
const SECS = { shape: ['scaleX', 'scaleY'], d3: ['rotX', 'rotY', 'persp', 'wrap', 'spin'], warp: ['ripple', 'twirl', 'bulge'], break: ['dissolve', 'morph'] };
const TITLES = { shape: ['scaleX', 'الحجم'], d3: ['cube', 'الأبعاد'], warp: ['ripple', 'التشويه'], break: ['shatter', 'التفكك'] };
for (const [sec, keys] of Object.entries(SECS)) {
  propSections.push((ed, layer, panel) => {
    const s = h('section.sec', { dataset: { sec } }, h('h3', { html: icon(TITLES[sec][0], 18) + ' ' + TITLES[sec][1] }));
    for (const k of keys) s.append(panel.propRow(layer, k));
    if (sec === 'd3') s.append(h('div.seg', ['cylinder', 'sphere', 'egg'].map((v) => h('button', { type: 'button', 'aria-pressed': (layer.wrapShape || 'cylinder') === v, 'aria-label': v, title: v, html: icon(v, 18), onclick: () => { layer.wrapShape = v; ed.commit(); ed.emit('select'); } }))));
    if (sec === 'break') {
      s.append(h('div.seg', ['glass', 'dust', 'fireworks'].map((v) => h('button', { type: 'button', 'aria-pressed': (layer.breakStyle || 'glass') === v, 'aria-label': v, title: v, html: icon(v === 'glass' ? 'shatter' : v, 18), onclick: () => { layer.breakStyle = v; ed.commit(); ed.emit('select'); } }))));
      s.append(btn('morph', 'إلى', () => pickTarget({ ed }), { iconOnly: true, testid: 'morph-target' }));
      s.append(h('div.seg', [['shape', 'shapes', 'شكل'], ['particles', 'sparkle__particles', 'جزيئات']].map(([v, ic, lb]) => h('button', { type: 'button', 'aria-pressed': (layer.morphStyle || 'shape') === v, 'aria-label': lb, title: lb, 'data-testid': 'morph-' + v, html: icon(ic, 18), onclick: () => { layer.morphStyle = v; ed.commit(); ed.emit('select'); } }))));
    }
    return s;
  });
}
// لا تُعرض هذه الخصائص داخل قسم «الحركة والشكل» العام
export const LAQTA_GROUPS = ['shape', 'd3', 'warp', 'break'];
