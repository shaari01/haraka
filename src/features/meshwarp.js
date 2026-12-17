// التشويه الحر بشبكة (رسالة 2 ديسمبر): شبكة نقاط فوق أي عنصر (نص، صورة، ملصق…)،
// اسحب أي نقطة فينثني العنصر بنعومة. كل سحبة مفتاح عند الزمن الحالي، فيتحرك التشويه مع الزمن.
import { h, btn, toast } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { stageTools } from '../ui/stage.js';
import { toolbarTools } from '../ui/editor.js';
import { propSections } from '../ui/props.js';
import { tabTools } from '../ui/mobile.js';
import { fullMatrix } from '../core/renderer.js';
import { getAsset, layerTime } from '../core/project.js';
import { setKey } from '../core/keyframes.js';
import { invert, apply, multiply } from '../core/math.js';
import { meshTrack, meshOffsets, meshPoint } from '../core/meshwarp.js';

const toLocal = (ed, layer, pt) => apply(invert(fullMatrix(ed.project, layer, ed.time)), pt.x, pt.y);
const round = (v) => Math.round(v * 10) / 10;
const dims = (ed, l) => { const a = getAsset(ed.project, l.assetId); return [a?.width || 100, a?.height || 100]; };

/** يمسح مفاتيح الشبكة كلها */
function clearKeys(l) {
  for (const k of Object.keys(l.tracks || {})) if (/^mesh_\d+_\d+_[xy]$/.test(k)) delete l.tracks[k];
}

/** شبكة جديدة بعدد خانات n×n (تمسح التشويه السابق) */
export function setMesh(ed, l, n) {
  if (!l) return;
  clearKeys(l);
  l.mesh = { cols: n, rows: n };
  ed.commit();
}

toolbarTools.push({ id: 'mesh', icon: 'mesh', label: 'شبكة', help: 'اسحب أي نقطة من الشبكة فينثني العنصر (يُنشأ مفتاح عند الزمن الحالي)' });

stageTools.mesh = {
  down(e, pt, stage) {
    const ed = stage.ed, l = ed.layer;
    if (!l || l.isCamera) { toast('اختر عنصرًا على المشهد أولًا', 'error'); return; }
    if (!l.mesh) { l.mesh = { cols: 3, rows: 3 }; ed.commit(); }
    const [w, hh] = dims(ed, l);
    const [x, y] = toLocal(ed, l, pt);
    const off = meshOffsets(l, layerTime(l, ed.time));
    const tol = 26 * stage.dpr / (Math.hypot(...stage.view.slice(0, 2)) * Math.hypot(...fullMatrix(ed.project, l, ed.time).slice(0, 2)));
    let best = null, bd = tol;
    for (let j = 0; j <= l.mesh.rows; j++) for (let i = 0; i <= l.mesh.cols; i++) {
      const [px, py] = meshPoint(l.mesh, off, w, hh, i, j);
      const d = Math.hypot(px - x, py - y);
      if (d < bd) { bd = d; best = { i, j, o: off[j * (l.mesh.cols + 1) + i] }; }
    }
    if (!best) { stage.invalidate(); return; }
    ed.meshPick = `${best.i}_${best.j}`;
    stage.meshDrag = { layer: l, ...best, x0: x, y0: y, moved: false };
    stage.invalidate();
  },
  move(e, pt, stage) {
    const d = stage.meshDrag;
    if (!d) return;
    const ed = stage.ed;
    const [x, y] = toLocal(ed, d.layer, pt);
    if (!d.moved && Math.hypot(x - d.x0, y - d.y0) < 1) return;
    d.moved = true;
    const lt = layerTime(d.layer, ed.time);
    d.layer.tracks ||= {};
    const tx = (d.layer.tracks[meshTrack(d.i, d.j, 'x')] ||= []);
    const ty = (d.layer.tracks[meshTrack(d.i, d.j, 'y')] ||= []);
    // أول سحبة بعد البداية: الشبكة مستقيمة في البداية ثم تنثني
    if (!tx.length && lt > 0) { setKey(tx, 0, 0); setKey(ty, 0, 0); }
    setKey(tx, lt, round(d.o[0] + x - d.x0), 'easeInOut');
    setKey(ty, lt, round(d.o[1] + y - d.y0), 'easeInOut');
    ed.live();
  },
  up(e, pt, stage) {
    const d = stage.meshDrag;
    stage.meshDrag = null;
    if (d?.moved) stage.ed.commit();
  },
  overlay(ctx, stage) {
    const ed = stage.ed, l = ed.layer;
    if (!l?.mesh) { stage.drawSelection?.(ctx, true); return; }
    const [w, hh] = dims(ed, l);
    const M = l.mesh, off = meshOffsets(l, layerTime(l, ed.time));
    const m = multiply(stage.view, fullMatrix(ed.project, l, ed.time));
    const P = (i, j) => apply(m, ...meshPoint(M, off, w, hh, i, j));
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5 * stage.dpr;
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 2 * stage.dpr;
    for (let j = 0; j <= M.rows; j++) { ctx.beginPath(); for (let i = 0; i <= M.cols; i++) { const [sx, sy] = P(i, j); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); } ctx.stroke(); }
    for (let i = 0; i <= M.cols; i++) { ctx.beginPath(); for (let j = 0; j <= M.rows; j++) { const [sx, sy] = P(i, j); j ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); } ctx.stroke(); }
    ctx.shadowBlur = 0;
    for (let j = 0; j <= M.rows; j++) for (let i = 0; i <= M.cols; i++) {
      const [sx, sy] = P(i, j);
      ctx.fillStyle = ed.meshPick === `${i}_${j}` ? '#C98BD9' : '#ffd23f';
      ctx.strokeStyle = '#1b1822'; ctx.lineWidth = 2.5 * stage.dpr;
      ctx.beginPath(); ctx.arc(sx, sy, 8 * stage.dpr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
};

// الجوال: أداة «شبكة» في تبويب «تحويل»، تفتح صفحة العزل والأداة على المشهد
tabTools.push({ tab: 'shape', id: 'mesh', icon: 'mesh', label: 'شبكة', iso: { secs: ['mesh'], tool: 'mesh' } });

propSections.push((ed, layer) => {
  if (!layer || layer.isCamera) return null;
  const sec = h('section.sec', { dataset: { sec: 'mesh' } }, h('h3', { html: icon('mesh', 18) + ' شبكة' }));
  const size = (n) => h('button', { type: 'button', class: 'btn', 'aria-pressed': layer.mesh?.cols === n, 'aria-label': `${n}×${n}`, title: `${n}×${n}`, 'data-testid': `mesh-${n}`, onclick: () => { setMesh(ed, layer, n); ed.tool = 'mesh'; ed.emit('tool'); ed.emit('select'); } }, `${n}×${n}`);
  sec.append(h('div.seg', size(2), size(3), size(4)));
  if (layer.mesh) {
    sec.append(h('div.btn-grid',
      btn('reset__X', 'استقامة', () => { clearKeys(layer); ed.commit(); ed.emit('select'); }, { iconOnly: true, testid: 'mesh-flat' }),
      btn('trash', 'إزالة', () => { clearKeys(layer); delete layer.mesh; ed.tool = 'select'; ed.emit('tool'); ed.commit(); ed.emit('select'); }, { iconOnly: true, cls: 'danger', testid: 'mesh-remove' })));
  }
  return sec;
});
