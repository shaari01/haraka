// الرسالة 4: نموذج «كلمة» على الجوال، و2.5D والتفكك والتحوّل، وألوان HSL، ونافذة النص، ومفاتيح الذكاء الاصطناعي على الجهاز
import { test, expect } from '@playwright/test';
import { makePng, newProject, importFile, ed, coverage } from './helpers.js';

const touch = (page, type, pts) => page.evaluate(({ type, pts }) => {
  const c = document.querySelector('.stage-canvas');
  for (const [id, x, y] of pts) c.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y, isPrimary: id === 1 }));
}, { type, pts });

test.describe('الجوال 360×800', () => {
  test.beforeEach(({ }, info) => { test.skip(info.project.name !== 'phone', 'خاص بالجوال'); });
  test.use({ viewport: { width: 360, height: 800 } });

  test('أيقونات 20px بلا كلمات، والعزل ≤ 20%، وتبويبات «تحويل» و«تحوّل»', async ({ page }) => {
    await newProject(page);
    await importFile(page, { name: 'أ.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#e63946', shape: 'rect' }) });
    for (const tab of ['elements', 'presets', 'frames', 'keys', 'draw', 'shape', 'magic', 'adjust', 'fx', 'scene']) {
      await page.getByTestId('tab-' + tab).click();
      const bad = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll('.m-top .btn, .m-tool, .m-tab')) {
          if (!el.offsetParent) continue;
          const ic = el.querySelector('.ic')?.getBoundingClientRect();
          const r = el.getBoundingClientRect();
          const text = [...el.childNodes].filter((n) => n.nodeType === 3 || (n.nodeType === 1 && !n.classList.contains('ic') && getComputedStyle(n).display !== 'none')).map((n) => n.textContent.trim()).join('');
          if (!ic || ic.width > 20.5 || r.width > 40.5 || text) out.push([el.dataset.testid, ic?.width, r.width, text]);
          const label = el.getAttribute('aria-label') || '';
          if (label.trim().split(/\s+/).length > 1) out.push([el.dataset.testid, 'label', label]);
        }
        return out;
      });
      expect(bad, tab).toEqual([]);
    }
    // صفحة العزل بأوامر: لف أسطواني ومفتاح
    await page.getByTestId('tab-shape').click();
    await page.getByTestId('mt-wrap').click();
    await expect(page.getByTestId('m-tabs')).toBeHidden();
    const H = await page.evaluate(() => { const s = document.querySelector('[data-testid=iso-sheet]').getBoundingClientRect(); return s.height / innerHeight; });
    expect(H).toBeLessThanOrEqual(0.2);
    await page.getByTestId('cmd-wrap').click();
    await page.evaluate(() => { const r = document.querySelector('[data-testid=cmd-slider]'); r.value = 100; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(await ed(page, (e) => e.layer.props.wrap)).toBe(1);
    await page.getByTestId('cmd-sphere').click();
    expect(await ed(page, (e) => e.layer.wrapShape)).toBe('sphere');
    await page.getByTestId('cmd-spin').click();
    await page.getByTestId('cmd-key').click();
    expect(await ed(page, (e) => e.layer.tracks.spin?.length)).toBe(1);
    await page.getByTestId('iso-ok').click();
    await expect(page.getByTestId('m-tabs')).toBeVisible();
    expect(await coverage(page, 0)).toBeGreaterThan(0.002); // WebGL رسم الكرة
  });

  test('قائمة السياق، وإيماءات التراجع، والتحديد المتعدد والتجميع', async ({ page }) => {
    await newProject(page);
    await importFile(page, { name: 'أ.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#e63946', shape: 'rect' }) });
    await importFile(page, { name: 'ب.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#2a9d8f', shape: 'rect' }) });
    const st = await page.getByTestId('stage').boundingBox();
    const cx = st.x + st.width / 2, cy = st.y + st.height / 2;
    // ضغطة مطوّلة على العنصر: قائمة بأيقونة وكلمة
    await touch(page, 'pointerdown', [[1, cx, cy]]);
    await page.waitForTimeout(700);
    await touch(page, 'pointerup', [[1, cx, cy]]);
    await expect(page.getByTestId('ctx-menu')).toBeVisible();
    await expect(page.getByTestId('ctx-copy')).toContainText('نسخ');
    await page.getByTestId('ctx-dup').click();
    expect(await ed(page, (e) => e.project.layers.length)).toBe(3);
    // نقرة بإصبعين: تراجع، وبثلاثة: إعادة
    await touch(page, 'pointerdown', [[1, 40, cy + 200]]); await touch(page, 'pointerdown', [[2, 120, cy + 200]]);
    await touch(page, 'pointerup', [[1, 40, cy + 200]]); await touch(page, 'pointerup', [[2, 120, cy + 200]]);
    await expect(page.getByTestId('mini-toast')).toHaveText('↶');
    expect(await ed(page, (e) => e.project.layers.length)).toBe(2);
    await touch(page, 'pointerdown', [[1, 40, cy + 200]]); await touch(page, 'pointerdown', [[2, 120, cy + 200]]); await touch(page, 'pointerdown', [[3, 200, cy + 200]]);
    await touch(page, 'pointerup', [[1, 40, cy + 200]]); await touch(page, 'pointerup', [[2, 120, cy + 200]]); await touch(page, 'pointerup', [[3, 200, cy + 200]]);
    expect(await ed(page, (e) => e.project.layers.length)).toBe(3);
    await page.evaluate(() => window.__editor.ed.undo());
    // ضغطة مطوّلة على مصغرة طبقة: تحديد متعدد ثم تجميع
    const first = page.getByTestId('m-layer').first();
    const b = await first.boundingBox();
    await page.evaluate(({ x, y }) => { document.querySelector('[data-testid=m-layer]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: x, clientY: y, pointerId: 9 })); }, { x: b.x + 10, y: b.y + 10 });
    await page.waitForTimeout(500);
    await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 9 })));
    await expect(page.getByTestId('multi-bar')).toBeVisible();
    await page.waitForTimeout(120);
    await page.getByTestId('m-layer').nth(1).click();
    await page.getByTestId('mb-group').click();
    const r = await ed(page, (e) => { const g = e.project.layers.find((l) => e.project.assets.find((a) => a.id === l.assetId)?.type === 'group'); return { g: !!g, kids: e.project.layers.filter((l) => l.parentId === g?.id).length }; });
    expect(r).toEqual({ g: true, kids: 2 });
  });

  test('التحوّل والتفكك والسلسلة، وألوان HSL، ونافذة النص', async ({ page }) => {
    await newProject(page);
    await importFile(page, { name: 'أ.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#e63946', shape: 'rect' }) });
    await importFile(page, { name: 'ب.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#2a9d8f' }) });
    await ed(page, (e) => e.select(e.project.layers[0].id));
    await page.getByTestId('tab-magic').click();
    await page.getByTestId('mt-morph').click();
    await page.getByTestId('cmd-target').click();
    const ids = await ed(page, (e) => [e.project.layers[0].morphTo, e.project.layers[1].id, e.project.layers[1].hidden]);
    expect(ids[0]).toBe(ids[1]); expect(ids[2]).toBe(true);
    await page.getByTestId('cmd-morph').click();
    await page.evaluate(() => { const r = document.querySelector('[data-testid=cmd-slider]'); r.value = 50; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(await ed(page, (e) => e.layer.props.morph)).toBe(0.5);
    await page.getByTestId('iso-ok').click();
    // السلسلة: دخول من الزاوية ← نبض ← تحوّل ← انفجار، بمعاينة ثم ✓
    await page.getByTestId('mt-chain').click();
    await page.getByTestId('try-ok').click();
    expect(await ed(page, (e) => e.project.anims.map((a) => a.effect))).toEqual(['corner', 'pulse', 'morph', 'fireworks']);
    // اللون: ثلاثة أشرطة
    await page.getByTestId('tab-adjust').click();
    await page.getByTestId('mt-look').click();
    await page.getByTestId('cmd-tint').click();
    await expect(page.locator('.iso-ctl [data-hsl]')).toHaveCount(3);
    await page.evaluate(() => { const r = document.querySelector('.iso-ctl [data-hsl="درجة"]'); r.value = 120; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(await ed(page, (e) => e.layer.props.tint)).toMatch(/^#[0-9a-f]{6}$/);
    await page.getByTestId('iso-ok').click();
    // نافذة النص فوق لوحة المفاتيح: حتى 4 أسطر
    await page.getByTestId('tab-elements').click();
    await page.getByTestId('mt-text').click();
    await page.getByTestId('cmd-new').click();
    await expect(page.getByTestId('text-window')).toBeVisible();
    await page.getByTestId('text-input').fill('١\n٢\n٣\n٤\n٥');
    await expect(page.getByTestId('text-input')).toHaveValue('١\n٢\n٣\n٤');
    await page.getByTestId('text-ok').click();
    await expect.poll(() => ed(page, (e) => e.project.assets.some((a) => a.type === 'text' && a.text === '١\n٢\n٣\n٤'))).toBe(true);
    await page.getByTestId('iso-ok').click();
  });

  test('مساحة عمل ثابتة، وصفحات النص والملصق والمؤثرات، والزمن «من، إلى» بالمقبضين', async ({ page }) => {
    await newProject(page);
    await importFile(page, { name: 'أ.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#e63946', shape: 'rect' }) });
    const stageH = () => page.evaluate(() => Math.round(document.querySelector('.workspace').getBoundingClientRect().height));
    const H0 = await stageH();
    for (const tab of ['elements', 'presets', 'frames', 'keys', 'draw', 'shape', 'magic', 'adjust', 'fx', 'scene']) {
      await page.getByTestId('tab-' + tab).click();
      expect(await stageH(), tab).toBe(H0);
    }
    // صفحة النص: نص جديد عند المؤشر لمدة ثانيتين، والمشهد كاملًا في الشريط
    await page.getByTestId('tab-elements').click();
    await page.getByTestId('mt-text').click();
    expect(await stageH()).toBe(H0);
    await expect(page.getByTestId('page-strip')).toBeVisible();
    await ed(page, (e) => e.setTime(1));
    await page.getByTestId('cmd-new').click();
    await page.getByTestId('text-input').fill('نص');
    await page.getByTestId('text-ok').click();
    await expect.poll(() => ed(page, (e) => e.layer && [e.layer.start, e.layer.end])).toEqual([1, 3]);
    // سحب «من» إلى اليسار و«إلى» إلى اليمين
    const drag = async (id, dx) => { const b = await page.getByTestId(id).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2, { steps: 4 }); await page.mouse.up(); };
    await drag('page-strip-start', -40);
    await drag('page-strip-end', 40);
    const [s, e2] = await ed(page, (e) => [e.layer.start, e.layer.end ?? e.project.duration]);
    expect(s).toBeLessThan(1); expect(e2).toBeGreaterThan(3);
    // لا عدادات للبدء والنهاية في أي مكان
    expect(await page.locator('input[type=number][aria-label*="يبدأ"], input[type=number][aria-label*="بداية"], input[type=number][aria-label*="المدة (ث)"]').count()).toBe(0);
    await page.getByTestId('iso-ok').click();
    // صفحة الملصق: يضاف عند المؤشر
    await ed(page, (e) => e.setTime(2));
    await page.getByTestId('mt-sticker').click();
    expect(await stageH()).toBe(H0);
    await page.getByTestId('sticker-item').first().click();
    await expect.poll(() => ed(page, (e) => e.layer.start)).toBe(2);
    await page.getByTestId('iso-ok').click();
    // صفحة المؤثرات: أيقونات وشريط واحد
    await page.getByTestId('tab-fx').click();
    await page.getByTestId('mt-effects').click();
    expect(await stageH()).toBe(H0);
    await page.getByTestId('cmd-fx-shadow').click();
    await page.evaluate(() => { const r = document.querySelector('[data-testid=cmd-slider]'); r.value = 70; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(await ed(page, (e) => e.layer.props.shadowOpacity)).toBeCloseTo(0.7);
    await page.getByTestId('iso-ok').click();
  });
});

test('نقرة على الشريط تنقل المؤشر إلى موضع الإصبع، والسحب الرأسي لا يغيّره', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'خاص بالجوال');
  await newProject(page);
  await importFile(page, { name: 'أ.png', mimeType: 'image/png', buffer: await makePng(page, { color: '#e63946', shape: 'rect' }) });
  await page.getByTestId('tab-adjust').click();
  await page.getByTestId('mt-look').click();
  const tap = (fx, dy = 0) => page.evaluate(({ fx, dy }) => {
    const r = document.querySelector('[data-testid=cmd-slider]'); const b = r.getBoundingClientRect();
    const x = b.left + 9 + fx * (b.width - 18), y = b.top + b.height / 2;
    const ev = (type, yy) => document.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 5, pointerType: 'touch', clientX: x, clientY: yy }));
    ev('pointerdown', y); if (dy) ev('pointermove', y + dy); ev('pointerup', y + dy);
    return +r.value;
  }, { fx, dy });
  const ltr = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid=cmd-slider]')).direction !== 'rtl');
  expect(await tap(ltr ? 0.75 : 0.25)).toBeCloseTo(75, -1);
  expect(await ed(page, (e) => e.layer.props.opacity)).toBeCloseTo(0.75, 1);
  expect(await tap(ltr ? 0.2 : 0.8, 40)).toBeCloseTo(75, -1); // تمرير رأسي: لا تغيير
});

test('مفاتيح API على الجهاز فقط: حفظ مشفّر وحالة وحذف', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('settings').click();
  await expect(page.getByTestId('ai-status-gemini')).toHaveText('—');
  await page.getByTestId('ai-key-gemini').fill('test-key-123');
  await page.getByTestId('ai-enc-gemini').check();
  await page.getByTestId('ai-save-gemini').click();
  await page.locator('.modal input.text').last().fill('عبارة');
  await page.getByTestId('prompt-ok').click();
  await expect(page.getByTestId('ai-status-gemini')).toHaveText('🔒');
  // المفتاح مخزن مشفّرًا في IndexedDB، لا في localStorage
  const rec = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('laqta-ai'); r.onsuccess = () => { const g = r.result.transaction('keys').objectStore('keys').get('gemini'); g.onsuccess = () => res(g.result); }; }));
  expect(rec.enc).toBe(true);
  expect(JSON.stringify(rec)).not.toContain('test-key-123');
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('test-key-123');
  await page.getByTestId('ai-del-gemini').click();
  await expect(page.getByTestId('ai-status-gemini')).toHaveText('—');
});
