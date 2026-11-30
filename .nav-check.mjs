import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
for (const [label, viewport] of [
  ['desktop', { width: 1440, height: 900 }],
  ['phone', { width: 390, height: 844 }],
]) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://127.0.0.1:5173/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(2500);
  const info = await page.evaluate(() => {
    const h = document.querySelector('.site-header');
    const aura = document.querySelector('.header-aura');
    const rail = document.querySelector('.header-art-rail');
    const cs = (el, p) => getComputedStyle(el, p);
    return {
      starfield: cs(h, '::before').backgroundImage.split('radial-gradient').length - 1,
      auraStars: cs(aura, '::before').animationName,
      blackHole: cs(rail, '::before').animationName,
      pulsar: cs(rail, '::after').animationName,
      supernova: cs(aura, '::after').animationName,
      brandSolar: document.querySelectorAll('.brand-solar, .brand-planet').length,
    };
  });
  console.log(label, JSON.stringify(info), 'errors:', errors.slice(0, 2));
  await page.screenshot({ path: `C:/Users/BEAST/AppData/Local/Temp/opencode/nav-${label}.png`, clip: { x: 0, y: 0, width: viewport.width, height: 170 } });
  await page.close();
}
await browser.close();
