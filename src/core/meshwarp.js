// التشويه الحر بشبكة (رسالة 2 ديسمبر): شبكة نقاط فوق العنصر، تُسحب كل نقطة بحرية،
// والعنصر كله ينثني بنعومة بين النقاط. كل سحبة مفتاح عند الزمن الحالي، فالتشويه نفسه يتحرك.
import { valueAt } from './keyframes.js';

export const meshTrack = (i, j, axis) => `mesh_${i}_${j}_${axis}`;

/** إزاحات نقاط الشبكة عند الزمن lt: مصفوفة [(cols+1)*(rows+1)] من [dx, dy] */
export function meshOffsets(layer, lt) {
  const M = layer.mesh;
  if (!M) return null;
  const out = [];
  for (let j = 0; j <= M.rows; j++) for (let i = 0; i <= M.cols; i++) {
    out.push([valueAt(layer.tracks?.[meshTrack(i, j, 'x')], lt, 0), valueAt(layer.tracks?.[meshTrack(i, j, 'y')], lt, 0)]);
  }
  return out;
}

export const meshMoved = (off) => !!off && off.some(([x, y]) => Math.abs(x) > 0.01 || Math.abs(y) > 0.01);

// كاتمل-روم: منحنى ناعم يمر بالنقاط نفسها
const cr = (p0, p1, p2, p3, t) => 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);

/** الإزاحة عند نقطة (u, v) بإحداثيات الشبكة (0..cols، 0..rows) */
export function meshDisplace(off, cols, rows, u, v) {
  const i = Math.min(cols - 1, Math.max(0, Math.floor(u))), j = Math.min(rows - 1, Math.max(0, Math.floor(v)));
  const tu = u - i, tv = v - j;
  const at = (a, b, k) => { a = Math.min(cols, Math.max(0, a)); b = Math.min(rows, Math.max(0, b)); return off[b * (cols + 1) + a][k]; };
  const res = [0, 0];
  for (let k = 0; k < 2; k++) {
    const r = [];
    for (let b = j - 1; b <= j + 2; b++) r.push(cr(at(i - 1, b, k), at(i, b, k), at(i + 1, b, k), at(i + 2, b, k), tu));
    res[k] = cr(r[0], r[1], r[2], r[3], tv);
  }
  return res;
}

/** شبكة مثلثات دقيقة (مصدر وهدف) جاهزة لـ drawMesh */
export function buildWarp(w, h, mesh, off, fine = 24) {
  const cols = Math.max(2, Math.round(fine * Math.min(1, w / h) + (w > h ? 4 : 0)));
  const rows = Math.max(2, Math.round(fine * Math.min(1, h / w) + (h > w ? 4 : 0)));
  const src = [], dst = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const x = (i / cols) * w, y = (j / rows) * h;
    const [dx, dy] = meshDisplace(off, mesh.cols, mesh.rows, (i / cols) * mesh.cols, (j / rows) * mesh.rows);
    src.push([x, y]); dst.push([x + dx, y + dy]);
  }
  return { cols, rows, src, dst };
}

/** موضع نقطة الشبكة (i, j) بعد الإزاحة، بإحداثيات العنصر */
export function meshPoint(mesh, off, w, h, i, j) {
  const o = off[j * (mesh.cols + 1) + i];
  return [(i / mesh.cols) * w + o[0], (j / mesh.rows) * h + o[1]];
}
