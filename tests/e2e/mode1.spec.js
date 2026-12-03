// الوضع 1: حركات جاهزة كما في PowerPoint
import { test, expect } from '@playwright/test';
import { makePng, importFile, ed, coverage, accept } from './helpers.js';

const phone = (page) => (page.viewportSize()?.width || 1000) < 600;

async function openTool(page, id) {
  if (phone(page)) {
    if (await page.getByTestId('iso-bar').isVisible()) await page.getByTestId('iso-ok').click();
    await page.getByTestId('tab-presets').click();
    await page.getByTestId('mt-' + id).click();
  }
}
async function addEffect(page, kind, effect) {
  await openTool(page, 'anim-add');
  await page.locator(`.ppt-kinds [data-kind="${kind}"]`).click();
  await page.locator(`.ppt-effects [data-effect="${effect}"]`).click();
  await expect(page.getByTestId('trial-bar')).toBeVisible();
  await accept(page);
}

test('الوضع 1: دخول وتأكيد وخروج، وجزء الحركات، ونسخ الحركة، وتسجيل شفاف', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('new-project').click();
  await page.locator('.mode-opt[data-mode="presets"]').click();
  await page.locator('[data-size="1:1"]').click();
  await page.locator('[data-bg="transparent"]').click();
  await page.getByTestId('create-project').click();
  await page.getByTestId('editor').waitFor();
  if (phone(page)) await expect(page.getByTestId('tab-presets')).toHaveAttribute('aria-selected', 'true');
  await importFile(page, { name: 'نجمة.png', mimeType: 'image/png', buffer: await makePng(page, { w: 300, h: 300 }) });
  await ed(page, (e) => { e.project.layers[0].props.x = 540; e.project.layers[0].props.y = 540; e.commit(); });

  await addEffect(page, 'entrance', 'fly');
  await addEffect(page, 'emphasis', 'pulse');
  await addEffect(page, 'exit', 'fade');
  expect(await ed(page, (e) => e.project.anims.map((a) => a.kind + ':' + a.effect))).toEqual(['entrance:fly', 'emphasis:pulse', 'exit:fade']);

  // ✕ يلغي المعاينة
  await openTool(page, 'anim-add');
  await page.locator('.ppt-kinds [data-kind="entrance"]').click();
  await page.locator('.ppt-effects [data-effect="wheel"]').click();
  await page.getByTestId('try-cancel').click();
  expect(await ed(page, (e) => e.project.anims.length)).toBe(3);

  // النتيجة في الإطارات: مخفي في البداية (خارج المشهد)، ظاهر بعد الدخول، مخفي بعد الخروج
  expect(await coverage(page, 0)).toBeLessThan(0.002);
  expect(await coverage(page, 0.7)).toBeGreaterThan(0.02);
  const end = await ed(page, (e) => e.project.duration);
  expect(await coverage(page, Math.min(end, 2.0))).toBeLessThan(0.002);

  // جزء الحركات: «مع السابقة» والتأخير والترتيب
  await openTool(page, 'anim-pane');
  await page.locator('.ppt-row').nth(1).locator('.ppt-name').click();
  await page.getByTestId('anim-settings').locator('[data-start="with"]').click();
  // المدة بسحب مقبض «إلى» (لا عدادات)
  const d0 = await ed(page, (e) => e.project.anims[1].dur);
  const hl = page.locator('[data-testid=anim-range-end]:visible, [data-testid=page-strip-end]:visible').first();
  await hl.scrollIntoViewIfNeeded();
  const hb = await hl.boundingBox();
  await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down();
  await page.mouse.move(hb.x + hb.width / 2 + 30, hb.y + hb.height / 2, { steps: 4 }); await page.mouse.up();
  const a1 = await ed(page, (e) => [e.project.anims[1].start, e.project.anims[1].dur]);
  expect(a1[0]).toBe('with');
  expect(a1[1]).toBeGreaterThan(d0);
  await page.locator('.ppt-row').nth(2).getByTestId('anim-earlier').click();
  expect(await ed(page, (e) => e.project.anims.map((a) => a.kind))).toEqual(['entrance', 'exit', 'emphasis']);

  // نسخ الحركة إلى عنصر آخر
  if (phone(page)) await page.getByTestId('iso-ok').click();
  await importFile(page, { name: 'دائرة.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#2a9d8f', shape: 'rect' }) });
  const [first, second] = await ed(page, (e) => e.project.layers.map((l) => l.id));
  await ed(page, (e, id) => e.select(id), first);
  if (phone(page)) { await page.getByTestId('tab-presets').click(); await page.getByTestId('mt-anim-painter').click(); }
  else await page.getByTestId('anim-painter').click();
  await ed(page, (e, id) => e.select(id), second);
  expect(await ed(page, (e, id) => e.project.anims.filter((a) => a.layerId === id).length, second)).toBe(3);

  // تسجيل: WebM بخلفية شفافة مختارة تلقائيًا
  if (phone(page)) { await page.getByTestId('m-home').click(); await page.getByTestId('hm-saveas').click(); await page.locator('[data-fmt="webm"]').click(); await page.getByTestId('saveas-ok').click(); }
  else await page.getByTestId('ppt-record').click();
  await expect(page.getByTestId('export-format')).toHaveValue('webm');
  await expect(page.getByTestId('export-transparent')).toBeChecked();
  await page.locator('select[aria-label="الدقة"]').selectOption('480');
  await page.getByTestId('do-export').click();
  await page.getByTestId('download').waitFor({ timeout: 90000 });
  expect(await page.evaluate(() => window.__editor.ed.lastExport.type)).toContain('webm');
});
