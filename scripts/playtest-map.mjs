// Local check against `npm run preview`. Requires playwright, which is not a project dependency.
import { chromium } from 'playwright';
import fs from 'node:fs';

const OUT = '/opt/cursor/artifacts';
fs.mkdirSync(OUT, { recursive: true });
const errors = [];

const browser = await chromium.launch({
  executablePath: '/usr/local/bin/google-chrome',
  headless: true,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--disable-gpu-sandbox',
    '--no-sandbox',
    '--disable-dev-shm-usage',
  ],
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  hasTouch: true,
  isMobile: true,
});
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
});

await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(700);

await page.evaluate(() => window.__TIMBER__.teleport(0, -10.5));
await page.waitForTimeout(500);
await page.keyboard.down('ArrowUp');
await page.waitForTimeout(700);
await page.keyboard.up('ArrowUp');
await page.waitForTimeout(350);
await page.screenshot({ path: `${OUT}/gate.png` });

const touch = await page.evaluate(() => ({
  gate: getComputedStyle(document.querySelector('#gate-unlock')).touchAction,
  loc: getComputedStyle(document.querySelector('#loc-pill')).touchAction,
  sheet: getComputedStyle(document.querySelector('#sheet-body')).touchAction,
}));
if (touch.gate === 'auto') errors.push(`gate touch-action ${touch.gate}`);
if (touch.loc === 'auto') errors.push(`loc touch-action ${touch.loc}`);
if (touch.sheet !== 'pan-y') errors.push(`sheet touch-action ${touch.sheet}`);

await page.click('#loc-pill');
await page.waitForTimeout(400);
const mapText = await page.locator('#sheet-body').innerText();
if (!/Pinewood Valley/.test(mapText) || !/Astral Sanctum/.test(mapText) || !/Celestial Grove/.test(mapText)) {
  errors.push('map sheet missing stages');
}
await page.screenshot({ path: `${OUT}/map.png` });

await page.evaluate(() => {
  window.__TIMBER__.getState().wood = 20000;
});
for (let i = 0; i < 3; i++) {
  await page.click('[data-act="unlock-next"]');
  await page.waitForTimeout(200);
}
const opened = await page.evaluate(() => window.__TIMBER__.getState().unlockedRoomIndex);
if (opened < 3) errors.push(`expected stage 2 open, got ${opened}`);
await page.click('[data-act="tp-3"]');
await page.waitForTimeout(900);
await page.screenshot({ path: `${OUT}/biome.png` });

const report = { touch, opened, errors };
console.log(JSON.stringify(report, null, 2));
await browser.close();
if (errors.length) process.exit(1);
