import { describe, it, expect } from 'vitest';
import { schedule, animState, createAnim, EFFECTS, pathOffset, animsEnd } from '../../src/core/pptanim.js';

const I = [1, 0, 0, 1, 490, 490]; // طبقة 100×100 في وسط مشهد 1080
const proj = (anims) => ({ width: 1080, height: 1080, duration: 10, anims });

describe('الحركات الجاهزة (PowerPoint)', () => {
  it('عدد الحركات كما في المواصفات', () => {
    // 13 دخولًا من PowerPoint + «من الزاوية»، و15 تأكيدًا + 4 تشويهات (الرسالة 4)
    expect(EFFECTS.entrance).toHaveLength(14);
    expect(EFFECTS.emphasis).toHaveLength(19);
    expect(EFFECTS.exit).toHaveLength(14);
    expect(EFFECTS.path).toHaveLength(6);
    expect(EFFECTS.d3.length).toBeGreaterThanOrEqual(7);
    expect(EFFECTS.shatter.map((e) => e.id)).toContain('morph');
  });
  it('ثلاثي الأبعاد والتفكك والتحوّل تعطي قيمًا لمحرك WebGL', () => {
    const a = createAnim('L', 'd3', 'cyl', { dur: 2 });
    const b = createAnim('L', 'shatter', 'glass', { dur: 1, start: 'after' });
    const c = createAnim('L', 'shatter', 'morph', { dur: 1, start: 'with', target: 'T' });
    const p = proj([a, b, c]);
    const L = { id: 'L' };
    const s1 = animState(p, L, 1, I, 100, 100);
    expect(s1.p3.wrap).toBe(1);
    expect(s1.p3.spin).toBeCloseTo(180, 0);
    expect(s1.p3._lay.wrapShape).toBe('cylinder');
    const s2 = animState(p, L, 2.5, I, 100, 100);
    expect(s2.p3.dissolve).toBeCloseTo(0.5, 1);
    expect(s2.p3._lay.morphTo).toBe('T');
    // التفكك يبقى بعد انتهائه
    expect(animState(p, L, 5, I, 100, 100).p3.dissolve).toBe(1);
  });
  it('التجميع: مبعثر قبل بدايته ومكتمل بعدها', () => {
    const a = createAnim('L', 'shatter', 'assemble', { dur: 1, delay: 1 });
    const p = proj([a]);
    expect(animState(p, { id: 'L' }, 0.5, I, 100, 100).p3.dissolve).toBe(1);
    expect(animState(p, { id: 'L' }, 3, I, 100, 100).p3.dissolve).toBeUndefined();
  });
  it('الهرس يغيّر العرض والطول عكسيًا', () => {
    const a = createAnim('L', 'emphasis', 'squash', { dur: 1 });
    const s = animState(proj([a]), { id: 'L' }, 0.25, I, 100, 100);
    expect(s.sx).toBeGreaterThan(1);
    expect(s.sy).toBeLessThan(1);
  });
  it('مع السابقة وبعد السابقة والتأخير', () => {
    const a = createAnim('L', 'entrance', 'fade', { dur: 1 });
    const b = createAnim('L', 'emphasis', 'pulse', { dur: 2, start: 'after' });
    const c = createAnim('M', 'entrance', 'fly', { dur: 1, start: 'with', delay: 0.5 });
    const d = createAnim('M', 'exit', 'fade', { dur: 1, start: 'after', repeat: 2 });
    const s = schedule(proj([a, b, c, d]));
    expect(s.get(a.id)).toMatchObject({ t0: 0, end: 1 });
    expect(s.get(b.id)).toMatchObject({ t0: 1, end: 3 });
    expect(s.get(c.id)).toMatchObject({ t0: 1.5, end: 2.5 });
    expect(s.get(d.id)).toMatchObject({ t0: 3, end: 5 });
    expect(animsEnd(proj([a, b, c, d]))).toBe(5);
  });
  it('مخفي قبل الدخول، ويطير من الأسفل، ويختفي بعد الخروج', () => {
    const a = createAnim('L', 'entrance', 'fly', { dur: 1, delay: 1 });
    const x = createAnim('L', 'exit', 'fade', { dur: 1 });
    const p = proj([a, x]);
    const L = { id: 'L' };
    expect(animState(p, L, 0.5, I, 100, 100).alpha).toBe(0);
    const s0 = animState(p, L, 1, I, 100, 100);
    expect(s0.m[5]).toBeGreaterThan(1000); // خارج المشهد من الأسفل
    const s1 = animState(p, L, 2, I, 100, 100);
    expect(s1.m[5]).toBeCloseTo(490);
    expect(s1.alpha).toBe(1);
    const mid = animState(p, L, 2.5, I, 100, 100).alpha; expect(mid).toBeGreaterThan(0.1); expect(mid).toBeLessThan(1);
    expect(animState(p, L, 3.2, I, 100, 100).alpha).toBe(0);
  });
  it('المسح يقص تدريجيًا، والتكبير/التصغير يبقى بعد انتهائه', () => {
    const w = createAnim('L', 'entrance', 'wipe', { dur: 1 });
    const g = createAnim('L', 'emphasis', 'growshrink', { dur: 1, amount: 2 });
    const p = proj([w, g]);
    expect(animState(p, { id: 'L' }, 0.5, I, 100, 100).clip.kind).toBe('wipe');
    const after = animState(p, { id: 'L' }, 5, I, 100, 100);
    expect(after.m[0]).toBeCloseTo(2);
    expect(after.clip).toBe(null);
  });
  it('مسار خط لأسفل يبقى في نهايته، والمسار الحر يتبع النقاط', () => {
    const l = createAnim('L', 'path', 'line', { dur: 1, dir: 'down' });
    const p = proj([l]);
    const end = animState(p, { id: 'L' }, 3, I, 100, 100);
    expect(end.m[5] - 490).toBeCloseTo(pathOffset(l, 1, 1080, 1080)[1]);
    expect(pathOffset({ effect: 'custom', points: [[0, 0], [100, 0], [100, 100]] }, 0.75)).toEqual([100, 50]);
  });
  it('تكرار حتى نهاية المشهد', () => {
    const a = createAnim('L', 'emphasis', 'pulse', { dur: 1, repeat: 'end' });
    const s = schedule(proj([a]));
    expect(s.get(a.id).end).toBe(10);
  });
});
