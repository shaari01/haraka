import { describe, it, expect } from 'vitest';
import { distanceTransform, shapeField, mixFields, targetBox } from '../../src/core/shapemorph.js';
import { meshDisplace, buildWarp, meshPoint, meshMoved } from '../../src/core/meshwarp.js';

// صورة RGBA صغيرة: مربع ملوّن في مكان معيّن
function square(W, H, x0, y0, x1, y1, rgb) {
  const d = new Uint8ClampedArray(W * H * 4);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const o = (y * W + x) * 4; d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = 255; }
  return d;
}
const alphaAt = (out, W, x, y) => out[(y * W + x) * 4 + 3];

describe('تحوّل الشكل', () => {
  it('المسافة إلى أقرب نقطة صحيحة ورقمها معروف', () => {
    const W = 7, H = 5, seed = new Uint8Array(W * H);
    seed[2 * W + 3] = 1;
    const { dist, near } = distanceTransform(seed, W, H);
    expect(dist[2 * W + 3]).toBe(0);
    expect(dist[0]).toBe(9 + 4);
    expect(near[4 * W + 6]).toBe(2 * W + 3);
  });

  it('الحقل سالب داخل الشكل وموجب خارجه، واللون خارجه من أقرب بكسل داخله', () => {
    const W = 20, H = 20;
    const f = shapeField(square(W, H, 5, 5, 15, 15, [200, 10, 10]), W, H);
    expect(f.sdf[10 * W + 10]).toBeLessThan(0);
    expect(f.sdf[1 * W + 1]).toBeGreaterThan(0);
    expect(f.col[(1 * W + 1) * 3]).toBe(200);
  });

  it('شكل فارغ لا يُحوَّل', () => {
    expect(shapeField(new Uint8ClampedArray(16 * 4), 4, 4)).toBeNull();
  });

  it('الإطار يبدأ بالشكل الأول وينتهي بالثاني، ويمر بلون ممزوج', () => {
    const W = 40, H = 20;
    const A = shapeField(square(W, H, 2, 5, 12, 15, [255, 0, 0]), W, H);
    const B = shapeField(square(W, H, 28, 5, 38, 15, [0, 0, 255]), W, H);
    const out = new Uint8ClampedArray(W * H * 4);
    mixFields(A, B, 0, out);
    expect(alphaAt(out, W, 7, 10)).toBe(255);
    expect(alphaAt(out, W, 33, 10)).toBe(0);
    mixFields(A, B, 1, out);
    expect(alphaAt(out, W, 7, 10)).toBe(0);
    expect(alphaAt(out, W, 33, 10)).toBe(255);
    expect(out[(10 * W + 33) * 4 + 2]).toBe(255);
    mixFields(A, B, 0.5, out);
    // في المنتصف: لون بين الأحمر والأزرق
    let r = 0, b = 0, n = 0;
    for (let i = 0; i < W * H; i++) if (out[i * 4 + 3] > 200) { r += out[i * 4]; b += out[i * 4 + 2]; n++; }
    if (n) { expect(Math.abs(r / n - b / n)).toBeLessThan(10); }
  });

  it('صندوق الهدف بمساحة العنصر الأول ومتوسَّط عليه', () => {
    const b = targetBox(200, 100, 50, 50);
    expect(Math.round(b.w * b.h)).toBe(20000);
    expect(b.x + b.w / 2).toBeCloseTo(100);
    expect(b.y + b.h / 2).toBeCloseTo(50);
  });
});

describe('الشبكة الحرة', () => {
  const M = { cols: 2, rows: 2 };
  const flat = Array.from({ length: 9 }, () => [0, 0]);

  it('شبكة مستقيمة لا تُزيح شيئًا', () => {
    expect(meshMoved(flat)).toBe(false);
    expect(meshDisplace(flat, 2, 2, 0.7, 1.3)).toEqual([0, 0]);
  });

  it('سحب نقطة الوسط يُزيح الوسط بالمقدار نفسه والأطراف ثابتة', () => {
    const off = flat.map((o) => [...o]);
    off[4] = [10, -6];
    expect(meshMoved(off)).toBe(true);
    const [dx, dy] = meshDisplace(off, 2, 2, 1, 1);
    expect(dx).toBeCloseTo(10); expect(dy).toBeCloseTo(-6);
    expect(meshDisplace(off, 2, 2, 0, 0)).toEqual([0, 0]);
    const mid = meshDisplace(off, 2, 2, 0.5, 1);
    expect(mid[0]).toBeGreaterThan(0); expect(mid[0]).toBeLessThan(10);
  });

  it('الشبكة الدقيقة تبدأ من زوايا العنصر وتمر بالنقطة المسحوبة', () => {
    const off = flat.map((o) => [...o]);
    off[4] = [20, 0];
    const g = buildWarp(100, 100, M, off, 8);
    expect(g.src[0]).toEqual([0, 0]);
    expect(g.dst[g.dst.length - 1]).toEqual([100, 100]);
    expect(meshPoint(M, off, 100, 100, 1, 1)).toEqual([70, 50]);
    const c = g.dst[(g.rows / 2) * (g.cols + 1) + g.cols / 2];
    expect(c[0]).toBeCloseTo(70);
  });
});
