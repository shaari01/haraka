import { describe, it, expect } from 'vitest';
import { sanitizePlan, planPrompt } from '../../src/core/aiplan.js';

describe('خطة الحركة من الذكاء الاصطناعي', () => {
  it('تقبل الحركات المعروفة وتحذف غيرها وتحصر القيم', () => {
    const p = sanitizePlan({ duration: 99, anims: [{ kind: 'entrance', effect: 'fly', dur: 1, dir: 'left' }, { kind: 'entrance', effect: 'nope' }, { kind: 'd3', effect: 'cyl', dur: 2, start: 'with' }],
      keys: [{ prop: 'x', t: 1, v: 100 }, { prop: 'opacity', t: 2, v: 5 }, { prop: 'evil', t: 0, v: 1 }, { prop: 'rotY', t: 'x', v: 1 }] });
    expect(p.duration).toBe(20);
    expect(p.anims.map((a) => a.effect)).toEqual(['fly', 'cyl']);
    expect(p.anims[1].start).toBe('with');
    expect(p.keys).toHaveLength(2);
    expect(p.keys[1].v).toBe(1);
  });
  it('الطلب لا يحمل اسم المستخدم ويصف المخطط', () => {
    const t = planPrompt({ width: 1080, height: 1080 }, { props: {}, tracks: {}, anchorX: 0.5, anchorY: 0.5 }, { width: 200, height: 100 }, 'يطير إلى الزاوية');
    expect(t).toContain('"anims"');
    expect(t).toContain('يطير إلى الزاوية');
  });
});
