// المرحلة 4: ضبط الصورة ومؤثرات الطبقة وخيارات المزج (كلها قابلة للتحريك بالمفاتيح)
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { propSections } from '../ui/props.js';
import { ADJUST_KEYS, EFFECTS, TEXTURES, BLENDS } from '../core/layerfx.js';
import { PROPS } from '../core/project.js';

propSections.push((ed, layer, panel) => {
  const sec = h('section.sec.adj-sec', { dataset: { sec: 'adjust' } }, h('h3', icon('sliders', 18), ' ضبط الصورة'));
  sec.append(panel.propRow(layer, 'brightness'));
  for (const k of ADJUST_KEYS) sec.append(panel.propRow(layer, k));
  sec.append(h('p.muted', 'كل قيمة قابلة للتحريك: اضغط ◆ بجانبها لوضع مفتاح عند هذا الزمن.'));
  return sec;
});

propSections.push((ed, layer, panel) => {
  const sec = h('section.sec.fx-list', { dataset: { sec: 'effects' } }, h('h3', icon('sparkle', 18), ' مؤثرات الطبقة'));
  for (const e of EFFECTS) {
    const isOn = layer.props[e.on] > 0.001 || !!layer.tracks[e.on]?.length;
    const cb = h('input', { type: 'checkbox', checked: isOn, 'aria-label': e.label, 'data-testid': 'fx-' + e.id, onclick: (ev) => ev.stopPropagation(), onchange: () => {
      const id = layer.id;
      ed.tryChange(e.label, (E) => {
        const L = E.layerById(id);
        if (cb.checked) L.props[e.on] = e.def;
        else { L.props[e.on] = 0; delete L.tracks[e.on]; }
      }, { group: 'fx-' + e.id, play: false });
    } });
    const det = h('details.fx-item', { open: isOn, dataset: { fx: e.id } }, h('summary', cb, h('span', e.label)));
    const keys = e.id === 'fill' ? ['tintAmount', 'tint'] : Object.keys(e.props);
    for (const k of keys) det.append(panel.propRow(layer, k));
    if (e.id === 'texture') {
      const sel = h('select', { 'aria-label': 'نوع النقش', onchange: () => { const id = layer.id; ed.tryChange('نقش: ' + sel.selectedOptions[0].text, (E) => { E.layerById(id).texture = sel.value; }, { group: 'tex', play: false }); } },
        TEXTURES.map(([v, l]) => h('option', { value: v, selected: (layer.texture || 'noise') === v }, l)));
      det.append(h('label.field', h('span', 'النوع'), sel));
    }
    sec.append(det);
  }
  return sec;
});

propSections.push((ed, layer, panel) => {
  const sec = h('section.sec', { dataset: { sec: 'blend' } }, h('h3', icon('layers', 18), ' خيارات المزج'));
  const sel = h('select', { 'aria-label': 'طريقة المزج', 'data-testid': 'blend-mode', onchange: () => {
    const id = layer.id;
    ed.tryChange('مزج: ' + sel.selectedOptions[0].text, (E) => { const L = E.layerById(id); if (sel.value === 'normal') delete L.blend; else L.blend = sel.value; }, { group: 'blend', play: false });
  } }, BLENDS.map(([v, l]) => h('option', { value: v, selected: (layer.blend || 'normal') === v }, l)));
  sec.append(h('label.field', h('span', 'طريقة المزج'), sel), panel.propRow(layer, 'opacity'));
  return sec;
});

export { PROPS };
