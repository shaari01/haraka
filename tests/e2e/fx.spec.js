// المرحلة 4: ضبط الصورة ومؤثرات الطبقة
import { test, expect } from '@playwright/test';
import { makePng, newProject, importFile, ed, coverage, accept } from './helpers.js';

const phone = (page) => (page.viewportSize()?.width || 1000) < 600;
async function open(page, id) {
  if (phone(page)) {
    if (await page.getByTestId('iso-bar').isVisible()) await page.getByTestId('iso-ok').click();
    await page.getByTestId(['effects', 'fx'].includes(id) ? 'tab-fx' : 'tab-adjust').click();
    await page.getByTestId('mt-' + id).click();
    if (id === 'effects') await page.getByTestId('cmd-fxmore').click();
  }
}
/** متوسط لون البكسلات المرسومة */
const avg = (page, t = 0) => page.evaluate((t) => {
  const ed = window.__editor.ed, p = ed.project;
  const c = document.createElement('canvas'); c.width = 200; c.height = 200;
  const g = c.getContext('2d', { willReadFrequently: true });
  window.__nabd.renderFrame(g, { ...p, background: null }, t, { cache: ed.cache, transparent: true });
  const d = g.getImageData(0, 0, 200, 200).data; let r = 0, gg = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; }
  return [r / n, gg / n, b / n];
}, t);

test('ضبط الصورة ومؤثرات الطبقة والمزج، وتحريك المؤثر بالمفاتيح', async ({ page }) => {
  await newProject(page);
  await importFile(page, { name: 'رمادي.png', mimeType: 'image/png', buffer: await makePng(page, { w: 200, h: 200, color: '#808080', shape: 'rect' }) });
  await ed(page, (e) => { e.layer.props.scale = 0.5; e.commit(); });
  const c0 = await coverage(page, 0);
  const a0 = await avg(page);

  // الظل الساقط: معاينة ثم ✓
  await open(page, 'effects');
  await page.getByTestId('fx-shadow').check();
  await expect(page.getByTestId('trial-bar')).toBeVisible();
  await accept(page);
  expect(await ed(page, (e) => e.layer.props.shadowOpacity)).toBeGreaterThan(0.1);
  expect(await coverage(page, 0)).toBeGreaterThan(c0 * 1.05);

  // الحد بلون أبيض يوسّع العنصر
  await page.getByTestId('fx-stroke').check();
  await accept(page);
  expect(await ed(page, (e) => e.layer.props.strokeOpacity)).toBe(1);

  // ضبط الحرارة يدفئ اللون (أحمر أكثر وأزرق أقل)
  await ed(page, (e) => { const l = e.layer; l.props.shadowOpacity = 0; l.props.strokeOpacity = 0; l.props.temperature = 80; e.commit(); });
  const warm = await avg(page);
  expect(warm[0]).toBeGreaterThan(a0[0] + 8);
  expect(warm[2]).toBeLessThan(a0[2] - 8);
  // التباين والتشبع والمنحنى تعمل دون أخطاء
  await ed(page, (e) => { const l = e.layer; l.props.temperature = 0; l.props.curveMids = 80; e.commit(); });
  expect((await avg(page))[1]).toBeGreaterThan(a0[1] + 5);

  // تحريك التوهج بالمفاتيح: مطفأ عند 0 وقوي عند 1 ث
  await ed(page, (e) => { const l = e.layer; l.props.curveMids = 0; e.setTime(0); e.setProp(l, 'glowOpacity', 0, { forceKey: true }); e.setTime(1); e.setProp(l, 'glowOpacity', 1, { forceKey: true }); e.commit(); });
  expect(await coverage(page, 1)).toBeGreaterThan(await coverage(page, 0) * 1.05);

  // المزج
  await open(page, 'blend');
  await page.getByTestId('blend-mode').selectOption('multiply');
  await accept(page);
  expect(await ed(page, (e) => e.layer.blend)).toBe('multiply');
});
