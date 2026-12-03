// الإصدار 2، المرحلة 6: واجهة التابلت (مثل Procreate) وواجهة اللابتوب (مثل Photoshop)
import { test, expect } from '@playwright/test';
import { ed } from './helpers.js';

async function create(page, mode = 'keys') {
  await page.goto('./');
  await page.getByTestId('new-project').click();
  await page.locator(`.mode-opt[data-mode="${mode}"]`).click();
  await page.locator('[data-size="1:1"]').click();
  await page.getByTestId('create-project').click();
  await page.getByTestId('editor').waitFor();
}
async function addImage(page, color = '#e63946', name = 'صورة.png') {
  await page.evaluate(async ({ color, name }) => {
    const c = document.createElement('canvas'); c.width = 200; c.height = 160;
    const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 200, 160);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    await window.__editor.library.importFiles([new File([blob], name, { type: 'image/png' })]);
  }, { color, name });
}

test('التابلت: تبويبات في الأعلى، وأدوات جانبية، ولوحة طبقات وخصائص قابلة للطي، وشرائح جانبية', async ({ page }, info) => {
  test.skip(info.project.name !== 'laptop', 'يكفي مرة');
  await page.setViewportSize({ width: 800, height: 1280 });
  await create(page, 'keys');
  await expect(page.locator('html')).toHaveClass(/ui-tablet/);
  await addImage(page);
  await expect(page.getByTestId('t-tabs')).toBeVisible();
  await expect(page.getByTestId('t-tools')).toBeVisible();
  await expect(page.getByTestId('m-tabs')).toBeHidden();
  // التبويبات في الشريط العلوي والأدوات في عمود جانبي
  const tabsBox = await page.getByTestId('t-tabs').boundingBox();
  expect(tabsBox.y).toBeLessThan(60);
  const toolsBox = await page.getByTestId('t-tools').boundingBox();
  expect(toolsBox.height).toBeGreaterThan(toolsBox.width * 3);
  // لوحة الطبقات
  await expect(page.getByTestId('lp-row')).toHaveCount(1);
  await page.getByTestId('lp-eye').click();
  expect(await ed(page, (e) => e.project.layers[0].visible)).toBe(false);
  await page.getByTestId('lp-eye').click();
  await page.getByTestId('lp-row').click();
  // أداة ذات إعدادات تعرض أقسامها فقط
  await page.getByTestId('ttab-adjust').click();
  await page.getByTestId('tt-adjust').click();
  await expect(page.getByTestId('pf-bar')).toBeVisible();
  await expect(page.locator('.props [data-sec="adjust"]')).toBeVisible();
  await expect(page.locator('.props [data-sec="transform"]')).toBeHidden();
  await page.getByTestId('pf-clear').click();
  await expect(page.locator('.props [data-sec="transform"]')).toBeVisible();
  // الشريحة الجانبية للشفافية: بلوحة المفاتيح أو السحب الرأسي
  await page.getByTestId('vs-opacity').focus();
  await page.keyboard.press('ArrowDown');
  expect(await ed(page, (e) => e.layer.props.opacity)).toBeLessThan(1);
  const tr = await page.locator('[data-testid=vs-scale] .vs-track').boundingBox();
  const s0 = await ed(page, (e) => e.layer.props.scale);
  await page.mouse.move(tr.x + tr.width / 2, tr.y + tr.height / 2);
  await page.mouse.down();
  await page.mouse.move(tr.x + tr.width / 2, tr.y + 10, { steps: 4 });
  await page.mouse.up();
  expect(await ed(page, (e) => e.layer.props.scale)).toBeGreaterThan(s0);
  // طي اللوحة
  await page.getByTestId('t-collapse').click();
  await expect(page.getByTestId('t-side')).toBeHidden();
  await page.getByTestId('t-side-open').click();
  await expect(page.getByTestId('t-side')).toBeVisible();
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(1);
});

test('اللابتوب: قوائم نصية وشريط خيارات ومرسى ولوحات وتبويبات وشريط حالة واختصارات', async ({ page }, info) => {
  test.skip(info.project.name !== 'laptop', 'يكفي مرة');
  await page.setViewportSize({ width: 1366, height: 768 });
  await create(page, 'keys');
  await expect(page.locator('html')).toHaveClass(/ui-laptop/);
  await addImage(page);
  for (const id of ['l-menubar', 'l-options', 'l-ptabs', 'l-dock', 'l-status', 'navigator']) await expect(page.getByTestId(id)).toBeVisible();
  await expect(page.getByTestId('l-status')).toContainText('1 طبقة');
  // قائمة تحرير ← تكرار
  await page.getByTestId('menu-تحرير').click();
  await page.getByTestId('ma-duplicate').click();
  expect(await ed(page, (e) => e.project.layers.length)).toBe(2);
  // Ctrl+D
  await page.locator('.stage-canvas').click({ position: { x: 5, y: 5 } });
  await page.evaluate(() => window.__editor.ed.select(window.__editor.ed.project.layers[0].id));
  await page.keyboard.press('Control+d');
  expect(await ed(page, (e) => e.project.layers.length)).toBe(3);
  // لوحة الطبقات في المرسى
  await page.getByTestId('dock-layers').click();
  await expect(page.locator('.l-dock [data-testid=lp-row]')).toHaveCount(3);
  // K مفتاح، ثم قائمة الزر الأيمن على المفتاح ← حذف
  await page.keyboard.press('k');
  expect(await ed(page, (e) => Object.values(e.layer.tracks).flat().length)).toBeGreaterThan(0);
  // التكبير بالأرقام
  const z0 = await page.getByTestId('zoom-pct').textContent();
  await page.getByTestId('opt-zoomin').click();
  await expect(page.getByTestId('zoom-pct')).not.toHaveText(z0);
  await page.keyboard.press('Control+0');
  await expect(page.getByTestId('zoom-pct')).toHaveText(z0);
  // الإطارات: N إطار جديد، و, و. للتنقل
  await page.keyboard.press('n');
  await page.keyboard.press('n');
  expect(await ed(page, (e) => e.project.frameList.length)).toBe(2);
  await page.keyboard.press(',');
  expect(await ed(page, (e) => e.frameIndex)).toBe(0);
  await page.keyboard.press('.');
  expect(await ed(page, (e) => e.frameIndex)).toBe(1);
  // المسافة تشغيل وإيقاف
  await page.keyboard.press('Space');
  expect(await ed(page, (e) => e.playing)).toBe(true);
  await page.keyboard.press('Space');
  expect(await ed(page, (e) => e.playing)).toBe(false);
  // السجل: الرجوع إلى بداية المشروع
  await page.getByTestId('dock-history').click();
  await expect(page.getByTestId('history-panel').locator('.l-hrow').first()).toBeVisible();
  await page.getByTestId('history-panel').locator('.l-hrow').first().click();
  expect(await ed(page, (e) => e.project.layers.length)).toBe(0);
  await page.keyboard.press('Control+Shift+z');
  expect(await ed(page, (e) => e.history.canUndo())).toBe(true);
  // تعديل اختصار: «إضافة مفتاح» إلى J
  await page.keyboard.press('Control+/');
  await expect(page.getByTestId('shortcuts')).toBeVisible();
  await page.getByTestId('kchange-addKey').click();
  await page.keyboard.press('j');
  await expect(page.getByTestId('kbd-addKey')).toHaveText('J');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('haraka-keys')).addKey)).toBe('J');
  await page.getByTestId('keys-reset').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('kbd-addKey')).toHaveText('K');
});

test('اللابتوب: قائمة الزر الأيمن على العنصر والمفتاح، وإخفاء المكتبة، والسمة', async ({ page }, info) => {
  test.skip(info.project.name !== 'laptop', 'يكفي مرة');
  await page.setViewportSize({ width: 1366, height: 768 });
  await create(page, 'keys');
  await addImage(page);
  // زر أيمن على العنصر في المنتصف
  const st = await page.locator('.stage-canvas').boundingBox();
  await page.mouse.click(st.x + st.width / 2, st.y + st.height / 2, { button: 'right' });
  await page.getByTestId('ma-duplicate').click();
  expect(await ed(page, (e) => e.project.layers.length)).toBe(2);
  // مفتاح ثم زر أيمن عليه في الخط الزمني
  await page.getByTestId('add-key').click();
  const key = page.locator('.timeline .key').first();
  await key.click({ button: 'right' });
  await page.getByTestId('km-delete').click();
  // إخفاء المكتبة يوسّع المعاينة
  const w0 = (await page.locator('.stage').boundingBox()).width;
  await page.getByTestId('menu-طبقة').click();
  await page.getByTestId('ma-library').click();
  await expect.poll(async () => (await page.locator('.stage').boundingBox()).width).toBeGreaterThan(w0 + 100);
  // السمة الفاتحة من قائمة عرض
  await page.getByTestId('menu-عرض').click();
  await page.getByTestId('ma-theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  // استيراد من برامجي: صندوق الوارد المشترك
  await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; c.getContext('2d').fillRect(0, 0, 64, 64);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    await new Promise((res) => { const rq = indexedDB.open('shared-media-inbox', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('items', { keyPath: 'id' }); rq.onsuccess = () => { const tx = rq.result.transaction('items', 'readwrite'); tx.objectStore('items').put({ id: 't1', name: 'من لوحة', mime: 'image/png', blob, created: Date.now(), from: 'suwar' }); tx.oncomplete = res; }; });
  });
  const assets0 = await ed(page, (e) => e.project.assets.length);
  await page.getByTestId('menu-ملف').click();
  await page.getByTestId('ma-importMine').click();
  await expect(page.getByTestId('mine-item')).toHaveCount(1);
  await page.getByTestId('mine-add').click();
  await expect.poll(() => ed(page, (e) => e.project.assets.length)).toBe(assets0 + 1);
});

test('دليل الأدوات داخل البرنامج: بحث وأقسام وتنزيل PDF وDOCX', async ({ page }, info) => {
  await page.goto('./');
  if ((page.viewportSize()?.width || 1000) < 600) await page.getByTestId('settings').click(); // الجوال: الدليل داخل الإعدادات
  await page.getByTestId('open-tools-guide').click();
  await expect(page.getByTestId('tools-guide')).toBeVisible();
  expect(await page.getByTestId('guide-sec').count()).toBeGreaterThanOrEqual(7);
  await page.getByTestId('guide-search').fill('دبابيس');
  await expect(page.getByTestId('guide-sec')).toHaveCount(1);
  await page.getByTestId('guide-search').fill('');
  for (const part of ['modes', 'ui', 'keys', 'basics']) await page.getByTestId('guide-' + part).click();
  await page.getByTestId('guide-keys').click();
  await expect(page.getByTestId('tools-guide')).toContainText('Ctrl+D');
  for (const id of ['guide-pdf', 'guide-docx']) {
    const href = await page.getByTestId(id).getAttribute('href');
    const res = await page.request.get(new URL(href, page.url()).href);
    expect(res.status(), href).toBe(200);
    expect((await res.body()).length).toBeGreaterThan(5000);
  }
  if (info.project.name === 'laptop') {
    await page.keyboard.press('Escape');
    await page.locator('.modal-back').click({ position: { x: 3, y: 3 } });
    await create(page, 'presets');
    await page.keyboard.press('F1');
    await expect(page.getByTestId('tools-guide')).toBeVisible();
  }
});
