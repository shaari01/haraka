// تحوّل الشكل من شكل إلى شكل، والتشويه الحر بالشبكة (2026/12/17)
import { test, expect } from '@playwright/test';
import { makePng, newProject, importFile, ed } from './helpers.js';

async function frame(page, t) {
  return page.evaluate((t) => {
    const ed = window.__editor.ed, p = ed.project;
    const c = document.createElement('canvas'); c.width = p.width / 4; c.height = p.height / 4;
    const g = c.getContext('2d', { willReadFrequently: true }); g.scale(0.25, 0.25);
    window.__nabd.renderFrame(g, p, t, { cache: ed.cache });
    return Array.from(g.getImageData(0, 0, c.width, c.height).data);
  }, t);
}
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };

test('تحوّل الشكل والشبكة الحرة يرسمان بلا أخطاء', async ({ page }, info) => {
  test.skip(info.project.name !== 'laptop', 'مرة واحدة تكفي');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await newProject(page);
  await importFile(page, { name: 'أ.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#e63946', shape: 'rect', w: 300, h: 300 }) });
  await importFile(page, { name: 'ب.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#2a9d8f', shape: 'star', w: 300, h: 300 }) });

  // الشبكة: سحب نقطة الوسط في عنصر المربع
  const flat = await frame(page, 0);
  await ed(page, (e) => {
    const l = e.project.layers.find((x) => !x.hidden) || e.project.layers[0];
    e.project.layers.forEach((x) => { x.props.x = 540; x.props.y = 540; x.props.scale = 2; });
    e.project.layers[1].hidden = true;
    l.mesh = { cols: 2, rows: 2 }; l.tracks ||= {};
    l.tracks.mesh_1_1_x = [{ t: 0, v: 120 }]; l.tracks.mesh_1_1_y = [{ t: 0, v: -90 }];
    e.commit();
  });
  const warped = await frame(page, 0);
  expect(diff(flat, warped)).toBeGreaterThan(0.5);

  // التحوّل: المربع إلى النجمة، بالشكل (الافتراضي)
  await ed(page, (e) => {
    const [a, b] = e.project.layers; delete a.mesh; a.tracks = {};
    a.morphTo = b.id; b.hidden = true; a.props.morph = 0; e.commit();
  });
  const m0 = await frame(page, 0);
  await ed(page, (e) => { e.project.layers[0].props.morph = 0.5; e.commit(); });
  const m5 = await frame(page, 0);
  await ed(page, (e) => { e.project.layers[0].props.morph = 1; e.commit(); });
  const m1 = await frame(page, 0);
  expect(diff(m0, m5)).toBeGreaterThan(0.5);
  expect(diff(m5, m1)).toBeGreaterThan(0.5);
  expect(errors).toEqual([]);
});
