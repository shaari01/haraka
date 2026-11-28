import { describe, it, expect } from 'vitest';
import { curveTable, hasEffects, hasAdjust, EFFECTS, ADJUST_KEYS } from '../../src/core/layerfx.js';
import { PROPS, PROP_KEYS } from '../../src/core/project.js';

describe('ضبط الصور ومؤثرات الطبقات', () => {
  it('كل الضبط والمؤثرات المطلوبة مسجلة كخصائص قابلة للتحريك', () => {
    expect(ADJUST_KEYS).toEqual(expect.arrayContaining(['contrast', 'saturation', 'temperature', 'clarity', 'curveShadows', 'curveMids', 'curveHighlights']));
    expect(EFFECTS.map((e) => e.id)).toEqual(['shadow', 'innerShadow', 'outerGlow', 'innerGlow', 'gradient', 'texture', 'bevel', 'fill', 'stroke']);
    for (const e of EFFECTS) for (const k of Object.keys(e.props)) { expect(PROPS[k]).toBeTruthy(); expect(PROP_KEYS).toContain(k); }
  });
  it('المنحنى المحايد خط مستقيم، ورفع الوسط يفتّح', () => {
    const t = curveTable(0, 0, 0, 5);
    expect(t).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(curveTable(0, 100, 0, 5)[2]).toBeGreaterThan(0.5);
  });
  it('التعرف على وجود ضبط أو مؤثر', () => {
    const base = {}; for (const k of PROP_KEYS) base[k] = PROPS[k].def;
    expect(hasAdjust(base)).toBeFalsy();
    expect(hasEffects(base)).toBe(false);
    expect(hasEffects({ ...base, shadowOpacity: 0.5 })).toBe(true);
    expect(hasAdjust({ ...base, temperature: 20 })).toBeTruthy();
  });
});
