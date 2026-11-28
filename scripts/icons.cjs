// يولّد أيقونات PNG من SVG باستخدام المتصفح
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, '../public/icons/icon.svg'), 'utf8');
  const font = fs.readFileSync(path.join(__dirname, '../node_modules/@fontsource/reem-kufi/files/reem-kufi-arabic-700-normal.woff2')).toString('base64');
  const b = await chromium.launch();
  const p = await b.newPage();
  for (const [name, size, pad] of [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['icon-maskable-512.png', 512, 0.12]]) {
    await p.setViewportSize({ width: size, height: size });
    const inner = Math.round(size * (1 - pad * 2));
    await p.setContent(`<html><head><style>@font-face{font-family:'Reem Kufi';font-weight:700;src:url(data:font/woff2;base64,${font})}</style></head><body style="margin:0;background:#121212;display:grid;place-items:center;width:${size}px;height:${size}px">
      <div style="width:${inner}px;height:${inner}px">${svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `)}</div></body></html>`);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(__dirname, '../public/icons/', name), omitBackground: false });
  }
  await b.close();
})();
