// المرحلة 5: مراجعة الوضع 3 — نسخ المفاتيح ولصقها وعكسها، وأدوات كتاب الرسم
import { test, expect } from '@playwright/test';
import { makePng, newProject, importFile, ed } from './helpers.js';

const phone = (page) => (page.viewportSize()?.width || 1000) < 600;
async function tool(page, id) {
  if (phone(page)) { await page.getByTestId('tab-keys').click(); await page.getByTestId('mt-' + id).click(); }
  else await page.getByTestId(id).click();
}

test('نسخ المفاتيح ولصقها وعكسها', async ({ page }) => {
  await newProject(page);
  await importFile(page, { name: 'أ.png', mimeType: 'image/png', buffer: await makePng(page) });
  await importFile(page, { name: 'ب.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#2a9d8f' }) });
  const [A, B] = await ed(page, (e) => e.project.layers.map((l) => l.id));
  await ed(page, (e, id) => { e.select(id); const l = e.layer; e.setTime(0); e.setProp(l, 'x', 100, { forceKey: true }); e.setTime(2); e.setProp(l, 'x', 900, { forceKey: true }); l.tracks.x[0].ease = 'easeIn'; e.commit(); }, A);
  await tool(page, 'keys-copy');
  await ed(page, (e, id) => { e.select(id); e.setTime(1); }, B);
  await tool(page, 'keys-paste');
  expect(await ed(page, (e) => e.layer.tracks.x.map((k) => [k.t, k.v]))).toEqual([[1, 100], [3, 900]]);
  await tool(page, 'keys-reverse');
  const rev = await ed(page, (e) => e.layer.tracks.x.map((k) => [k.t, k.v, k.ease]));
  expect(rev.map((k) => [k[0], k[1]])).toEqual([[1, 900], [3, 100]]);
  expect(rev[0][2]).toBe('easeOut'); // البداية الناعمة تصير نهاية ناعمة
});

test('كتاب الرسم: قلم وفرشاة ناعمة وممحاة فقط', async ({ page }) => {
  await newProject(page);
  if (phone(page)) { await page.getByTestId('tab-elements').click(); await page.getByTestId('mt-new-drawing').click(); }
  else await page.getByTestId('new-drawing').click();
  const modes = await page.locator('.draw-sec [data-brush]').evaluateAll((els) => [...new Set(els.map((e) => e.dataset.brush))]);
  expect(modes).toEqual(['pen', 'soft', 'eraser']);
});
