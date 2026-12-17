// أدوات مشتركة للاختبارات الآلية في المتصفح
export async function makePng(page, { w = 300, h = 200, color = '#e63946', shape = 'star' } = {}) {
  const b64 = await page.evaluate(({ w, h, color, shape }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = color;
    if (shape === 'star') {
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? Math.min(w, h) * 0.2 : Math.min(w, h) * 0.48;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        g.lineTo(w / 2 + r * Math.cos(a), h / 2 + r * Math.sin(a));
      }
      g.fill();
    } else if (shape === 'photo') {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#87ceeb'); gr.addColorStop(0.6, '#2a6f97'); gr.addColorStop(1, '#013a63');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 200; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.5})`; g.fillRect(Math.random() * w, h * 0.55 + Math.random() * h * 0.45, 8, 2); }
    } else { g.fillRect(0, 0, w, h); }
    return c.toDataURL('image/png').split(',')[1];
  }, { w, h, color, shape });
  return Buffer.from(b64, 'base64');
}

export async function newProject(page, { size = '1:1' } = {}) {
  await page.goto('./');
  await page.getByTestId('new-project').click();
  await page.locator(`[data-size="${size}"]`).click();
  await page.getByTestId('create-project').click();
  await page.getByTestId('editor').waitFor();
}

export async function importFile(page, file) {
  const isPhone = (page.viewportSize()?.width || 1000) < 900;
  const before = await page.evaluate(() => window.__editor?.ed.project.assets.length || 0);
  let backTab = null;
  if (isPhone && !(await page.locator('.library.open').count())) {
    if ((page.viewportSize()?.width || 1000) < 600 && !(await page.getByTestId('m-library').isVisible())) {
      if (await page.getByTestId('iso-ok').isVisible()) await page.getByTestId('iso-ok').click();
      backTab = await page.locator('.m-tab[aria-selected="true"]').getAttribute('data-testid');
      await page.getByTestId('tab-elements').click();
    }
    await page.getByTestId('m-library').click();
    if (await page.getByTestId('add-lib').isVisible()) await page.getByTestId('add-lib').click(); // «+» يعرض: ملف، استوديو، مكتبتي
  }
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('import').click();
  await (await chooser).setFiles(file);
  await page.waitForFunction((n) => window.__editor?.ed.project.assets.length > n && !window.__editor.ed.importing, before);
  if (isPhone && await page.locator('.library.open').count()) await page.locator('.library [data-testid=panel-close]').click();
  if (backTab) await page.getByTestId(backTab).click();
}

/** نافذة التصدير: زر «تصدير» على الحاسوب، و🏠 ← حفظ باسم ← صيغة على الجوال */
export async function openExport(page) {
  if ((page.viewportSize()?.width || 1000) < 600) {
    if (await page.getByTestId('iso-ok').isVisible()) await page.getByTestId('iso-ok').click();
    await page.getByTestId('m-home').click();
    await page.getByTestId('hm-saveas').click();
    await page.locator('[data-fmt="mp4"]').click();
    await page.getByTestId('saveas-ok').click();
  } else await page.getByTestId('export').click();
}

export async function openLibrary(page) {
  if ((page.viewportSize()?.width || 1000) < 900 && !(await page.locator('.library.open').count())) { await page.getByTestId('m-library').click(); if (await page.getByTestId('add-lib').isVisible()) await page.getByTestId('add-lib').click(); }
}
export async function closePanels(page) {
  for (const sel of ['.library.open', '.props.open']) if (await page.locator(sel).count()) await page.locator(sel + ' [data-testid=panel-close]').click();
}

export const ed = (page, fn, arg) => page.evaluate(new Function('arg', `const ed = window.__editor.ed; return (${fn})(ed, arg);`), arg);

/** نسبة البكسلات المرسومة (غير الشفافة) في إطار عند الزمن t بخلفية شفافة */
export async function coverage(page, t) {
  return page.evaluate((t) => {
    const ed = window.__editor.ed, p = ed.project;
    const c = document.createElement('canvas'); c.width = 270; c.height = Math.round(270 * p.height / p.width);
    const g = c.getContext('2d', { willReadFrequently: true });
    window.__nabd.renderFrame(g, { ...p, background: null }, t, { cache: ed.cache, transparent: true });
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 20) n++;
    return n / (c.width * c.height);
  }, t);
}

/** اعتماد المعاينة الجارية (زر ✓) */
export async function accept(page) {
  await page.getByTestId('try-ok').click();
  await page.getByTestId('trial-bar').waitFor({ state: 'hidden' });
}

// الجوال (نموذج «كلمة»): أدوات المشهد داخل صفحات عزل؛ استدعاؤها ثانية يعتمد ويعود
const TOOL_TAB = { path: ['keys', 'pathsec'], draw: ['draw', 'drawsec'], perform: ['keys', 'perform'], cine: ['fx', 'cinesec'], puppet: ['shape', 'puppetsec'] };
/** يختار أداة المشهد: من شريط الأدوات على الحاسوب، ومن تبويبها على الجوال */
export async function useTool(page, id) {
  if ((page.viewportSize()?.width || 1000) < 600) {
    const [tab, mt] = TOOL_TAB[id];
    if (await page.getByTestId('iso-ok').isVisible()) {
      const cur = await page.evaluate(() => window.__editor.ed.tool);
      await page.getByTestId('iso-ok').click();
      if (cur === id) return;
    }
    await page.getByTestId('tab-' + tab).click();
    await page.getByTestId('mt-' + mt).click();
  } else await page.getByTestId('tool-' + id).click();
}
/** معرّف الزر بحسب الواجهة (الجوال له شريطه العلوي) */
export const tid = (page, desk, phone) => ((page.viewportSize()?.width || 1000) < 600 ? phone : desk);
