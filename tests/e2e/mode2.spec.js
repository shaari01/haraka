// الوضع 2: إطارات وطبقات كما في Photoshop
import { test, expect } from '@playwright/test';
import { makePng, importFile, ed, accept } from './helpers.js';

const phone = (page) => (page.viewportSize()?.width || 1000) < 600;
const thumbs = (page) => page.locator(phone(page) ? '.m-panel [data-testid=frame-th]' : '.props [data-testid=frame-th]');
async function tool(page, id, laptopId = id) {
  if (!phone(page) && !laptopId) return;
  if (phone(page)) {
    if (await page.getByTestId('iso-bar').isVisible()) await page.getByTestId('iso-ok').click();
    await page.getByTestId('tab-frames').click();
    await page.getByTestId('mt-' + id).click();
  } else await page.getByTestId(laptopId).click();
}

test('الوضع 2: إطار جديد، وموضع لكل إطار، وإطارات وسيطة، ومدة، وظهور، وقشرة البصل', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('new-project').click();
  await page.locator('.mode-opt[data-mode="frames"]').click();
  await page.locator('[data-size="1:1"]').click();
  await page.getByTestId('create-project').click();
  await page.getByTestId('editor').waitFor();
  await importFile(page, { name: 'كرة.png', mimeType: 'image/png', buffer: await makePng(page, { w: 120, h: 120 }) });
  await expect(thumbs(page)).toHaveCount(1);

  // الإطار 1: يسار
  await ed(page, (e) => { e.setProp(e.layer, 'x', 200); e.commit(); });
  await tool(page, 'frame-new');
  await expect(thumbs(page)).toHaveCount(2);
  // الإطار 2: يمين (الطبقة نفسها لا تُنسخ)
  await ed(page, (e) => { e.setProp(e.layer, 'x', 800); e.commit(); });
  const st = await ed(page, (e) => ({ n: e.project.layers.length, f: e.project.frameList.map((f) => e.project.layers[0].frames[f.id].x) }));
  expect(st).toEqual({ n: 1, f: [200, 800] });

  // إطارات وسيطة: من 1 إلى 2، عددها 4
  await ed(page, (e) => e.setTime(0.01, { snap: false }));
  await tool(page, 'frame-tween', null); // على الحاسوب القسم ظاهر في الخصائص
  await page.getByTestId('tween-to').selectOption('1');
  await page.getByTestId('tween-count').fill('4');
  await page.getByTestId('tween-go').click();
  await accept(page);
  const xs = await ed(page, (e) => e.project.frameList.map((f) => Math.round(e.project.layers[0].frames[f.id].x)));
  expect(xs).toEqual([200, 320, 440, 560, 680, 800]);
  await expect(thumbs(page)).toHaveCount(6);

  // المدة: 0.5 ث للإطار الحالي
  if (phone(page)) { await tool(page, 'frame-dur'); await page.getByTestId('fdur-0.5').click(); }
  else await page.getByTestId('frame-dur').selectOption('0.5');
  expect(await ed(page, (e) => e.frame.dur)).toBe(0.5);

  // إخفاء الطبقة في هذا الإطار فقط
  if (phone(page)) await tool(page, 'frame-visible');
  else await page.getByTestId('frame-visible').uncheck();
  const vis = await ed(page, (e) => e.project.frameList.map((f) => e.project.layers[0].frames[f.id].visible !== false));
  expect(vis.filter((v) => !v)).toHaveLength(1);

  // التنقل وقشرة البصل
  await thumbs(page).nth(3).click();
  expect(await ed(page, (e) => e.frameIndex)).toBe(3);
  await tool(page, 'frame-onion');
  expect(await ed(page, (e) => e.onion)).toBe(true);
  // التكرار 3 مرات يضاعف مدة المشهد
  const d1 = await ed(page, (e) => e.project.duration);
  await ed(page, (e) => { e.project.frameLoop = '3'; e.commit(); });
  expect(await ed(page, (e) => e.project.duration)).toBeCloseTo(d1 * 3, 2);
});
