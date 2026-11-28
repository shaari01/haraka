import { describe, it, expect } from 'vitest';
import { createProject, createAsset, createLayer, evalLayer } from '../../src/core/project.js';
import { syncFrames, insertFrame, deleteFrame, tween, propagate, setFrameState, frameIndexAt } from '../../src/core/frames.js';

function setup() {
  const p = createProject({ preset: '1:1', mode: 'frames', fps: 30 });
  const a = createAsset('image', { name: 'x', width: 100, height: 100 });
  p.assets.push(a);
  const l = createLayer(p, a);
  p.layers.push(l);
  syncFrames(p);
  return { p, l };
}
const full = (l, id) => ({ x: l.props.x, y: l.props.y, scale: l.props.scale, rotation: l.props.rotation, opacity: l.props.opacity, blur: 0, brightness: 1, tintAmount: 0, ...(l.frames?.[id] || {}) });

describe('الوضع 2: الإطارات', () => {
  it('الطبقة واحدة وحالتها لكل إطار', () => {
    const { p, l } = setup();
    const f0 = p.frameList[0];
    setFrameState(l, f0.id, 'x', 100);
    const f1 = insertFrame(p, 0);
    expect(l.frames[f1.id].x).toBe(100); // الإطار الجديد ينسخ الحالي
    setFrameState(l, f1.id, 'x', 500);
    setFrameState(l, f1.id, 'visible', false);
    syncFrames(p);
    expect(p.layers).toHaveLength(1);
    expect(p.duration).toBeCloseTo(0.2);
    expect(evalLayer(l, 0.05).x).toBe(100);
    expect(evalLayer(l, 0.15).x).toBe(500);
    expect(evalLayer(l, 0.15).opacity).toBe(0);
    expect(frameIndexAt(p, 0.15)).toBe(1);
  });
  it('إطارات وسيطة تحسب الحركة بين إطارين', () => {
    const { p, l } = setup();
    setFrameState(l, p.frameList[0].id, 'x', 0);
    const f1 = insertFrame(p, 0);
    setFrameState(l, f1.id, 'x', 100);
    const made = tween(p, 0, 1, 4, full);
    expect(made).toHaveLength(4);
    expect(p.frameList).toHaveLength(6);
    expect(p.frameList.map((f) => l.frames[f.id].x)).toEqual([0, 20, 40, 60, 80, 100]);
  });
  it('الظهور في إطار ثم الاختفاء يتدرج في الوسيطة', () => {
    const { p, l } = setup();
    const f1 = insertFrame(p, 0);
    setFrameState(l, f1.id, 'visible', false);
    tween(p, 0, 1, 1, full);
    expect(l.frames[p.frameList[1].id].opacity).toBeCloseTo(0.5);
  });
  it('النشر لكل الإطارات والحذف والتكرار', () => {
    const { p, l } = setup();
    insertFrame(p, 0); insertFrame(p, 1);
    setFrameState(l, p.frameList[1].id, 'y', 42);
    propagate(p, 1, [l.id]);
    expect(p.frameList.every((f) => l.frames[f.id].y === 42)).toBe(true);
    expect(deleteFrame(p, 0)).toBe(true);
    expect(p.frameList).toHaveLength(2);
    p.frameLoop = '3';
    syncFrames(p);
    expect(p.duration).toBeCloseTo(0.6);
  });
});
