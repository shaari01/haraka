// الإصدار 2: اختيار الوضع، وواجهة الجوال (تبويبات، طبقات، أدوات، عزل)، والمقاسات الثلاثة
import { test, expect } from '@playwright/test';
import { makePng, importFile, ed } from './helpers.js';

async function create(page, mode) {
  await page.goto('./');
  await page.getByTestId('new-project').click();
  await page.locator(`.mode-opt[data-mode="${mode}"]`).click();
  await page.locator('[data-size="1:1"]').click();
  await page.locator('[data-bg="transparent"]').click();
  await page.getByTestId('create-project').click();
  await page.getByTestId('editor').waitFor();
}

test('مشروع جديد بوضع وخلفية شفافة', async ({ page }) => {
  await create(page, 'frames');
  expect(await ed(page, (e) => [e.project.mode, e.project.background])).toEqual(['frames', null]);
  await page.evaluate(() => document.title).then((t) => expect(t).toContain('لقطة'));
});

test('الجوال: تبويبات وطبقات وأدوات وصفحة العزل', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'خاص بالجوال');
  await page.setViewportSize({ width: 360, height: 800 });
  await create(page, 'keys');
  await expect(page.locator('html')).toHaveClass(/ui-mobile/);
  await expect(page.getByTestId('tab-keys')).toHaveAttribute('aria-selected', 'true'); // يفتح على تبويب وضعه
  await importFile(page, { name: 'أ.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#e63946' }) });
  await importFile(page, { name: 'ب.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#2a9d8f' }) });
  await expect(page.getByTestId('m-layer')).toHaveCount(2);
  // ترتيب التبويبات من الأسفل: التبويبات ثم الطبقات ثم الأدوات
  const y = async (id) => (await page.getByTestId(id).boundingBox()).y;
  expect(await y('m-tabs')).toBeGreaterThan(await y('m-layers'));
  expect(await y('m-layers')).toBeGreaterThan(await y('m-tools'));
  // قائمة الطبقة: ضغطة على الطبقة المختارة (إخفاء ثم إظهار ثم للخلف)
  const selLayer = () => page.locator('[data-testid=m-layer].sel');
  await selLayer().click();
  await page.getByTestId('lm-visible').click();
  expect(await ed(page, (e) => e.layer.visible)).toBe(false);
  await selLayer().click();
  await page.getByTestId('lm-visible').click();
  await selLayer().click();
  await page.getByTestId('lm-back').click();
  const top = await ed(page, (e) => e.project.layers[1].name);
  expect(top).toContain('أ');
  // صفحة العزل: ✕ يعيد كل شيء
  await page.getByTestId('tab-keys').click();
  await page.getByTestId('mt-transform').click();
  await expect(page.getByTestId('iso-bar')).toBeVisible();
  await expect(page.getByTestId('m-tabs')).toBeHidden();
  expect(await ed(page, (e) => e.isolate.alpha)).toBeCloseTo(0.3);
  const x0 = await ed(page, (e) => e.layer.props.x);
  await page.getByTestId('prop-x').fill('100');
  await page.getByTestId('prop-x').press('Enter');
  expect(await ed(page, (e) => e.layer.props.x)).toBe(100);
  await page.getByTestId('iso-cancel').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('iso-bar')).toBeHidden();
  expect(await ed(page, (e) => e.layer.props.x)).toBe(x0);
  // ✓ يعتمد
  await page.getByTestId('mt-transform').click();
  await page.getByTestId('prop-x').fill('120');
  await page.getByTestId('prop-x').press('Enter');
  await page.getByTestId('iso-ok').click();
  expect(await ed(page, (e) => e.layer.props.x)).toBe(120);
  // زر الرجوع = ✕
  await page.getByTestId('mt-transform').click();
  await page.goBack();
  await expect(page.getByTestId('iso-bar')).toBeHidden();
  expect(await ed(page, (e) => [e.isolate, e.layer.props.x])).toEqual([null, 120]);
  // 🏠: جديد، فتح، حفظ، حفظ باسم، إعدادات، إنهاء
  await page.getByTestId('m-home').click();
  for (const id of ['hm-new', 'hm-open', 'hm-save', 'hm-saveas', 'hm-settings', 'hm-quit']) await expect(page.getByTestId(id)).toBeVisible();
});

test('المقاسات الثلاثة: الواجهة المناسبة بلا تمرير أفقي', async ({ page }, info) => {
  test.skip(info.project.name !== 'laptop', 'يكفي مرة');
  // ملء الشاشة يمنع تغيير حجم النافذة في الاختبار
  await page.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
  for (const [w, hh, cls] of [[360, 800, 'ui-mobile'], [800, 1280, 'ui-tablet'], [1366, 768, 'ui-laptop']]) {
    await page.evaluate(() => document.fullscreenElement && document.exitFullscreen()).catch(() => {});
    await page.setViewportSize({ width: w, height: hh });
    await create(page, 'presets');
    await expect(page.locator('html')).toHaveClass(new RegExp(cls));
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over, `${w}×${hh}`).toBeLessThanOrEqual(1);
    await expect(page.getByTestId(cls === 'ui-mobile' ? 'm-play' : 'play')).toBeVisible();
  }
});

test('الإعدادات: فرض الواجهة والسمة الفاتحة', async ({ page }, info) => {
  test.skip(info.project.name !== 'laptop', 'يكفي مرة');
  await page.goto('./');
  await page.getByTestId('settings').click();
  await page.locator('[data-ui="mobile"]').click();
  await page.locator('[data-theme="light"]').click();
  await expect(page.locator('html')).toHaveClass(/ui-mobile/);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveClass(/ui-mobile/);
});
