// لقطة: حركات مبهرة بـ WebGL
// - ثلاثي الأبعاد المزيّف (2.5D): لفّ العنصر على أسطوانة أو كرة أو بيضة، ودورانه حول X وY، مع منظور.
// - تشويه حي: تموج، ودوامة، وانتفاخ.
// - تفكك: زجاج يتحطم، وغبار، وألعاب نارية، ثم التجميع (القيمة من 1 إلى 0).
// - تحوّل (Morph): جزيئات العنصر تطير لتكوّن عنصرًا آخر.
// كل القيم خصائص عادية للطبقة، فتُحرَّك بالمفاتيح والإطارات والحركات الجاهزة.

export const DEFORM_KEYS = ['rotX', 'rotY', 'persp', 'wrap', 'spin', 'ripple', 'twirl', 'bulge', 'dissolve', 'morph'];

/** هل تحتاج الطبقة إلى المرور بمحرك WebGL الآن؟ */
export function needsDeform(s, layer) {
  return Math.abs(s.rotX || 0) > 0.01 || Math.abs(s.rotY || 0) > 0.01 || (s.wrap || 0) > 0.001
    || Math.abs(s.ripple || 0) > 0.001 || Math.abs(s.twirl || 0) > 0.01 || Math.abs(s.bulge || 0) > 0.001
    || ((s.dissolve || 0) > 0.001) || ((s.morph || 0) > 0.001 && !!layer.morphTo);
}

const SHAPES = { cylinder: 0, sphere: 1, egg: 2 };
const STYLES = { glass: 0, dust: 1, fireworks: 2 };
const D2R = Math.PI / 180;

let G = null; // سياق WebGL مشترك
function gl() {
  if (G !== null) return G || null;
  try {
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, preserveDrawingBuffer: true, antialias: true });
    if (!g) { G = false; return null; }
    G = { canvas, g, progs: {}, bufs: {}, tex: [g.createTexture(), g.createTexture()] };
    build(G);
  } catch (e) { console.warn("fx3d", e?.message || e); G = false; return null; }
  return G;
}

const MESH_VS = `
attribute vec2 a_uv; attribute vec2 a_c; attribute float a_r;
uniform vec2 u_size; uniform vec2 u_out; uniform float u_k;
uniform vec4 u_rot; // rotX, rotY, persp, wrap
uniform vec4 u_wr;  // shape, spin, glass, time
varying vec2 v_uv; varying float v_a;
const float PI = 3.14159265;
vec3 place(vec2 uv) {
  vec2 p = (uv - 0.5) * u_size;
  float wrap = u_rot.w;
  if (wrap < 0.001) return vec3(p, 0.0);
  float R = u_size.x / (2.0 * PI) / wrap;
  float th = p.x / R + u_wr.y * wrap;
  if (u_wr.x < 0.5) return vec3(R * sin(th), p.y, R * cos(th) - R);
  float ph = clamp(p.y / R, -PI * 0.5, PI * 0.5);
  float sx = 1.0, sy = 1.0;
  if (u_wr.x > 1.5) { sy = 1.28; sx = 1.0 - 0.14 * sin(ph); }
  return vec3(R * sin(th) * cos(ph) * sx, R * sin(ph) * sy, R * cos(th) * cos(ph) - R);
}
vec3 rot3(vec3 p) {
  float cy = cos(u_rot.y), sy = sin(u_rot.y);
  p = vec3(p.x * cy + p.z * sy, p.y, -p.x * sy + p.z * cy);
  float cx = cos(u_rot.x), sx = sin(u_rot.x);
  return vec3(p.x, p.y * cx - p.z * sx, p.y * sx + p.z * cx);
}
void main() {
  vec3 p = place(a_uv);
  float d = u_wr.z;
  v_a = 1.0;
  if (d > 0.0) {
    vec3 c = place(a_c);
    float m = max(u_size.x, u_size.y);
    float ang = (a_r - 0.5) * d * 9.0;
    vec2 q = p.xy - c.xy;
    q = vec2(q.x * cos(ang) - q.y * sin(ang), q.x * sin(ang) + q.y * cos(ang));
    vec2 dir = normalize(c.xy + vec2(a_r - 0.5, fract(a_r * 7.13) - 0.5) * m * 0.3 + 0.0001);
    float e = 1.0 - pow(1.0 - d, 2.0);
    c.xy += dir * m * e * (0.35 + a_r * 0.9);
    c.y += d * d * m * 0.6;
    c.z += (a_r - 0.5) * m * e;
    p = vec3(c.xy + q * (1.0 - d * 0.3), c.z);
    v_a = clamp(1.0 - d * d * 1.1, 0.0, 1.0);
  }
  p = rot3(p);
  float D = max(u_size.x, u_size.y) * (1.2 + 4.0 * (1.0 - u_rot.z));
  float s = D / max(D - p.z, D * 0.05);
  vec2 o = p.xy * s;
  v_uv = a_uv;
  gl_Position = vec4(o.x / u_out.x * 2.0, -o.y / u_out.y * 2.0, 0.0, 1.0);
}`;

const MESH_FS = `
precision highp float;
uniform sampler2D u_tex; uniform vec2 u_size; uniform vec4 u_warp; // ripple, twirl, bulge, time
uniform vec3 u_mask; // dissolve, style, alpha
uniform float u_back;
varying vec2 v_uv; varying float v_a;
void main() {
  float m = max(u_size.x, u_size.y);
  vec2 asp = u_size / m;
  vec2 q = (v_uv - 0.5) * asp;
  float r = length(q), R0 = 0.5 * max(asp.x, asp.y);
  if (r < R0) {
    float k = 1.0 - r / R0;
    float a = u_warp.y * k * k;
    q = vec2(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a));
    q *= 1.0 - u_warp.z * (1.0 - (r / R0) * (r / R0)) * 0.55;
  }
  if (r > 0.0001) q += (q / r) * u_warp.x * 0.025 * sin(r * 70.0 - u_warp.w * 9.0);
  vec2 uv = q / asp + 0.5;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) discard;
  vec4 c = texture2D(u_tex, uv);
  float d = u_mask.x;
  if (d > 0.0) {
    if (u_mask.y > 0.5 && u_mask.y < 1.5) { float lt = clamp(d * 1.7 - (1.0 - v_uv.x) * 0.7, 0.0, 1.0); if (lt > 0.001) discard; }
    else if (u_mask.y > 1.5) c *= clamp(1.0 - d * 5.0, 0.0, 1.0);
  }
  float a = v_a * u_mask.z;
  if (!gl_FrontFacing) a *= u_back;
  gl_FragColor = c * a;
}`;

const PT_VS = `
attribute vec2 a_uv; attribute vec2 a_uv2; attribute vec4 a_col; attribute vec4 a_col2; attribute float a_r;
uniform vec2 u_size; uniform vec2 u_out; uniform vec3 u_p; // d, style (1 dust, 2 fireworks, 3 morph), point size
varying vec4 v_col;
float ease(float x) { return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) / 2.0; }
void main() {
  float m = max(u_size.x, u_size.y);
  vec2 p = (a_uv - 0.5) * u_size;
  float d = u_p.x;
  vec4 col = a_col;
  float a = 1.0;
  if (u_p.y < 1.5) {
    float lt = clamp(d * 1.7 - (1.0 - a_uv.x) * 0.7, 0.0, 1.0);
    if (lt <= 0.0) a = 0.0;
    float e = lt * lt;
    p += vec2(m * 0.7 * e * (0.4 + a_r), -m * 0.35 * e * fract(a_r * 3.7) + sin(lt * 9.0 + a_r * 20.0) * m * 0.04 * lt);
    a *= 1.0 - lt;
  } else if (u_p.y < 2.5) {
    float e = 1.0 - pow(1.0 - d, 3.0);
    vec2 dir = normalize(p + vec2(a_r - 0.5, fract(a_r * 9.1) - 0.5) * m * 0.25 + 0.0001);
    p += dir * m * e * (0.3 + a_r * 1.1);
    p.y += d * d * m * 0.45;
    a = clamp(d * 8.0, 0.0, 1.0) * (1.0 - d * d);
  } else {
    float lt = clamp(d * 1.4 - a_r * 0.4, 0.0, 1.0);
    float e = ease(lt);
    vec2 p2 = (a_uv2 - 0.5) * u_size;
    vec2 mid = mix(p, p2, e);
    vec2 n = vec2(-(p2.y - p.y), p2.x - p.x);
    mid += n * sin(3.14159 * e) * (a_r - 0.5) * 0.6;
    p = mid;
    col = mix(a_col, a_col2, e);
    a = clamp(min(d, 1.0 - d) * 12.0, 0.0, 1.0);
  }
  v_col = col * a;
  gl_PointSize = u_p.z * (u_p.y > 1.5 && u_p.y < 2.5 ? 1.0 + d : 1.0);
  gl_Position = vec4(p.x / u_out.x * 2.0, -p.y / u_out.y * 2.0, 0.0, 1.0);
}`;
const PT_FS = `precision highp float; varying vec4 v_col; void main() { vec2 c = gl_PointCoord - 0.5; if (dot(c, c) > 0.25) discard; gl_FragColor = v_col; }`;

function compile(g, vs, fs) {
  const p = g.createProgram();
  for (const [type, src] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) {
    const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s));
    g.attachShader(p, s);
  }
  g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
  const loc = {};
  const n = g.getProgramParameter(p, g.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const u = g.getActiveUniform(p, i); loc[u.name] = g.getUniformLocation(p, u.name); }
  const na = g.getProgramParameter(p, g.ACTIVE_ATTRIBUTES);
  for (let i = 0; i < na; i++) { const a = g.getActiveAttrib(p, i); loc[a.name] = g.getAttribLocation(p, a.name); }
  return { p, loc };
}

const rnd = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** شبكة مثلثات منفصلة (لكل مثلث مركزه ورقم عشوائي، للتحطم) */
function meshData(n, jitter) {
  const pts = [];
  const P = (i, j) => {
    const edge = i === 0 || j === 0 || i === n || j === n;
    const k = i * 131 + j * 17;
    return [i / n + (edge ? 0 : (rnd(k) - 0.5) * jitter / n), j / n + (edge ? 0 : (rnd(k + 5) - 0.5) * jitter / n)];
  };
  let t = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    for (const tri of [[a, b, c], [a, c, d]]) {
      const cx = (tri[0][0] + tri[1][0] + tri[2][0]) / 3, cy = (tri[0][1] + tri[1][1] + tri[2][1]) / 3, r = rnd(t++ * 3.3);
      for (const v of tri) pts.push(v[0], v[1], cx, cy, r);
    }
  }
  return new Float32Array(pts);
}

function build(S) {
  const g = S.g;
  S.progs.mesh = compile(g, MESH_VS, MESH_FS);
  S.progs.pt = compile(g, PT_VS, PT_FS);
  for (const [name, n, j] of [['fine', 40, 0], ['shards', 9, 0.9]]) {
    const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b);
    const data = meshData(n, j);
    g.bufferData(g.ARRAY_BUFFER, data, g.STATIC_DRAW);
    S.bufs[name] = { b, count: data.length / 5 };
  }
  S.bufs.pts = g.createBuffer();
  for (const t of S.tex) {
    g.bindTexture(g.TEXTURE_2D, t);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  }
}

function upload(S, i, canvas) {
  const g = S.g;
  g.activeTexture(g.TEXTURE0 + i);
  g.bindTexture(g.TEXTURE_2D, S.tex[i]);
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, canvas);
}

function drawMesh(S, buf, U, front, back) {
  const g = S.g, { p, loc } = S.progs.mesh;
  g.useProgram(p);
  g.bindBuffer(g.ARRAY_BUFFER, buf.b);
  const st = 20;
  g.enableVertexAttribArray(loc.a_uv); g.vertexAttribPointer(loc.a_uv, 2, g.FLOAT, false, st, 0);
  g.enableVertexAttribArray(loc.a_c); g.vertexAttribPointer(loc.a_c, 2, g.FLOAT, false, st, 8);
  g.enableVertexAttribArray(loc.a_r); g.vertexAttribPointer(loc.a_r, 1, g.FLOAT, false, st, 16);
  g.uniform2f(loc.u_size, U.w, U.h); g.uniform2f(loc.u_out, U.ow, U.oh);
  g.uniform4f(loc.u_rot, U.rotX, U.rotY, U.persp, U.wrap);
  g.uniform4f(loc.u_wr, U.shape, U.spin, U.glass, U.time);
  g.uniform4f(loc.u_warp, U.ripple, U.twirl, U.bulge, U.time);
  g.uniform3f(loc.u_mask, U.maskD, U.maskStyle, U.alpha);
  g.uniform1f(loc.u_back, U.back);
  g.uniform1i(loc.u_tex, U.tex);
  g.enable(g.CULL_FACE);
  g.frontFace(g.CW); // المحور الرأسي مقلوب في gl_Position، فالوجه الأمامي يصبح باتجاه عقارب الساعة
  // الوجه الخلفي أولًا ثم الأمامي: أسطوانة شفافة يُرى ظهرها من خلالها
  for (const [face, on] of [[g.FRONT, back], [g.BACK, front]]) { if (!on) continue; g.cullFace(face); g.drawArrays(g.TRIANGLES, 0, buf.count); }
  g.disable(g.CULL_FACE);
  for (const k of ['a_uv', 'a_c', 'a_r']) g.disableVertexAttribArray(loc[k]);
}

/** عينات من بكسلات اللوح: موضع ولون لكل نقطة */
function samplePixels(c, max = 9000) {
  const w = c.width, h = c.height;
  const step = Math.max(1, Math.ceil(Math.sqrt((w * h) / (max * 2.2))));
  const data = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const out = [];
  for (let y = step / 2 | 0; y < h; y += step) for (let x = step / 2 | 0; x < w; x += step) {
    const i = (y * w + x) * 4, a = data[i + 3];
    if (a < 24) continue;
    out.push([x / w, y / h, data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, a / 255]);
  }
  return { pts: out, step };
}

function drawPoints(S, list, U) {
  const g = S.g, { p, loc } = S.progs.pt;
  if (!list.length) return;
  const arr = new Float32Array(list.length * 13);
  list.forEach((q, i) => arr.set(q, i * 13));
  g.useProgram(p);
  g.bindBuffer(g.ARRAY_BUFFER, S.bufs.pts);
  g.bufferData(g.ARRAY_BUFFER, arr, g.STREAM_DRAW);
  const st = 52;
  const at = (name, n, off) => { if (loc[name] == null || loc[name] < 0) return; g.enableVertexAttribArray(loc[name]); g.vertexAttribPointer(loc[name], n, g.FLOAT, false, st, off); };
  at('a_uv', 2, 0); at('a_uv2', 2, 8); at('a_col', 4, 16); at('a_col2', 4, 32); at('a_r', 1, 48);
  g.uniform2f(loc.u_size, U.w, U.h); g.uniform2f(loc.u_out, U.ow, U.oh);
  g.uniform3f(loc.u_p, U.d, U.style, U.size);
  g.drawArrays(g.POINTS, 0, list.length);
  for (const k of ['a_uv', 'a_uv2', 'a_col', 'a_col2', 'a_r']) if (loc[k] >= 0) g.disableVertexAttribArray(loc[k]);
}

const pm = (r, g, b, a) => [r * a, g * a, b * a, a];

// مطابقة نقاط عنصرين للتحوّل: ترتيب بحسب الزاوية حول المركز ثم المسافة
const morphCache = new WeakMap();
function morphPairs(A, B, key, holder) {
  const hit = morphCache.get(holder);
  if (hit && hit.key === key) return hit.list;
  const n = Math.max(A.length, B.length);
  if (!A.length || !B.length) return [];
  const order = (L) => L.map((q) => ({ q, k: Math.atan2(q[1] - 0.5, q[0] - 0.5) * 3 + Math.hypot(q[0] - 0.5, q[1] - 0.5) })).sort((a, b) => a.k - b.k).map((x) => x.q);
  const a = order(A), b = order(B);
  const list = [];
  for (let i = 0; i < n; i++) {
    const p = a[Math.floor(i * a.length / n)], q = b[Math.floor(i * b.length / n)];
    list.push([p[0], p[1], q[0], q[1], ...pm(p[2], p[3], p[4], p[5]), ...pm(q[2], q[3], q[4], q[5]), rnd(i * 1.7)]);
  }
  morphCache.set(holder, { key, list });
  return list;
}

function rasterCanvas(i) {
  rasterCanvas.c ||= [];
  return (rasterCanvas.c[i] ||= document.createElement('canvas'));
}

/**
 * يرسم الطبقة مشوّهة في السياق c (المصفوفة مضبوطة على إحداثيات الطبقة 0..w، 0..h).
 * raster(ctx, k): يرسم محتوى الطبقة العادي في لوح بمقياس k.
 * target: {raster(ctx,k), w, h} للتحوّل.
 */
export function drawDeformed(c, { s, layer, w, h, t, m, raster, target }) {
  const S = gl();
  if (!S) return false;
  const g = S.g;
  const kWorld = Math.hypot(m[0], m[1]) || 1;
  const k = Math.min(2, Math.max(0.25, kWorld), 1600 / Math.max(w, h));
  const tw = Math.max(2, Math.round(w * k)), th = Math.max(2, Math.round(h * k));
  const src = rasterCanvas(0);
  src.width = tw; src.height = th;
  const sc = src.getContext('2d', { willReadFrequently: true });
  sc.setTransform(k, 0, 0, k, 0, 0);
  raster(sc, k);
  const d = Math.max(0, Math.min(1, s.dissolve || 0));
  const style = STYLES[layer.breakStyle || 'glass'] ?? 0;
  const morph = target ? Math.max(0, Math.min(1, s.morph || 0)) : 0;
  const big = d > 0 || morph > 0;
  const pad = Math.max(w, h) * (big ? 0.9 : (s.wrap > 0 || s.rotX || s.rotY ? 0.35 : 0.12));
  const ow = w + pad * 2, oh = h + pad * 2;
  const ko = Math.min(k, 2400 / Math.max(ow, oh));
  const cw = Math.max(2, Math.round(ow * ko)), ch = Math.max(2, Math.round(oh * ko));
  if (S.canvas.width !== cw || S.canvas.height !== ch) { S.canvas.width = cw; S.canvas.height = ch; }
  g.viewport(0, 0, cw, ch);
  g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
  g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  upload(S, 0, src);
  const U = {
    w, h, ow, oh, rotX: (s.rotX || 0) * D2R, rotY: (s.rotY || 0) * D2R, persp: Math.max(0, Math.min(1, s.persp ?? 0.5)), wrap: Math.max(0, Math.min(1, s.wrap || 0)),
    shape: SHAPES[layer.wrapShape || 'cylinder'] ?? 0, spin: (s.spin || 0) * D2R, glass: 0, time: t,
    ripple: s.ripple || 0, twirl: (s.twirl || 0) * D2R, bulge: s.bulge || 0, maskD: 0, maskStyle: 0, alpha: 1, back: 0.4, tex: 0
  };
  const ptSize = Math.max(1.5, Math.min(6, 2.2 * ko * Math.max(w, h) / 500));
  if (morph > 0) {
    const tc = rasterCanvas(1);
    // الهدف يُرسم في صندوق العنصر نفسه مع حفظ نسبته
    const fit = Math.min(w / target.w, h / target.h);
    tc.width = tw; tc.height = th;
    const tctx = tc.getContext('2d', { willReadFrequently: true });
    tctx.setTransform(k * fit, 0, 0, k * fit, (w - target.w * fit) / 2 * k, (h - target.h * fit) / 2 * k);
    target.raster(tctx, k * fit);
    if (morph < 0.2) { U.alpha = 1 - morph * 5; drawMesh(S, S.bufs.fine, U, true, true); }
    if (morph > 0.8) { upload(S, 1, tc); U.tex = 1; U.alpha = (morph - 0.8) * 5; drawMesh(S, S.bufs.fine, U, true, true); U.tex = 0; }
    if (morph < 0.999) {
      const A = samplePixels(src, 7000).pts, B = samplePixels(tc, 7000).pts;
      const list = morphPairs(A, B, `${layer.morphTo}|${tw}x${th}|${A.length}|${B.length}`, layer);
      drawPoints(S, list, { w, h, ow, oh, d: morph, style: 3, size: ptSize });
    }
  } else if (d > 0 && style === 0) {
    U.glass = d;
    drawMesh(S, S.bufs.shards, U, true, true);
  } else {
    if (d > 0) { U.maskD = d; U.maskStyle = style; }
    if (d < 0.999) drawMesh(S, S.bufs.fine, U, true, true);
    if (d > 0) {
      const { pts } = samplePixels(src, 9000);
      const list = pts.map((q, i) => [q[0], q[1], 0, 0, ...pm(q[2], q[3], q[4], q[5]), 0, 0, 0, 0, rnd(i * 2.3)]);
      drawPoints(S, list, { w, h, ow, oh, d, style, size: ptSize });
    }
  }
  c.drawImage(S.canvas, 0, 0, cw, ch, -pad, -pad, ow, oh);
  return true;
}

export const deformSupported = () => !!gl();
