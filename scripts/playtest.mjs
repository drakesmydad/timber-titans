// Local check against `npm run preview`. Install playwright separately; it is not a project dependency.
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
await page.waitForTimeout(600);

const probe = await page.evaluate(() => {
  const canvas = document.querySelector('canvas');
  const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
  const samples = [];
  if (gl) {
    const w = canvas.width;
    const h = canvas.height;
    const pix = new Uint8Array(4);
    const points = [
      [0.5, 0.75],
      [0.5, 0.45],
      [0.5, 0.2],
      [0.2, 0.4],
      [0.8, 0.55],
    ];
    for (const [nx, ny] of points) {
      const x = Math.min(w - 1, Math.max(0, Math.floor(nx * w)));
      const y = Math.min(h - 1, Math.max(0, Math.floor(ny * h)));
      gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pix);
      samples.push([pix[0], pix[1], pix[2]]);
    }
  }
  const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  return {
    width: canvas?.width ?? 0,
    height: canvas?.height ?? 0,
    samples,
    overflow,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  };
});

const varied = new Set(probe.samples.map((s) => s.join(','))).size;
const sum = probe.samples.reduce((acc, s) => acc + s[0] + s[1] + s[2], 0);
if (!probe.samples.length || sum < 30 || varied < 2) {
  errors.push(`blank canvas ${JSON.stringify(probe)}`);
}
if (probe.overflow > 1) errors.push(`horizontal overflow ${probe.overflow}`);

async function shot(name) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
}

// Walk toward the immortal tree and chop.
await page.keyboard.down('ArrowUp');
let afterChop = { chops: 0, wood: 0, pos: { x: 0, z: 0 } };
for (let i = 0; i < 24; i++) {
  await page.waitForTimeout(150);
  afterChop = await page.evaluate(() => ({
    chops: window.__TIMBER__.chopCount(),
    wood: window.__TIMBER__.getState().wood,
    pos: window.__TIMBER__.pos(),
  }));
  if (afterChop.chops >= 1) break;
}
await page.keyboard.up('ArrowUp');
if (await page.locator('#sheet').evaluate((el) => el.classList.contains('open'))) {
  await page.click('#sheet-close');
  await page.waitForTimeout(200);
}

await page.click('[data-tab="upgrades"]');
await page.waitForTimeout(400);
const beforeStrength = await page.evaluate(() => window.__TIMBER__.getState().strength);
await page.click('[data-act="buy-strength"]');
await page.waitForTimeout(200);
const afterStrength = await page.evaluate(() => window.__TIMBER__.getState().strength);
if (afterStrength !== beforeStrength + 1) errors.push(`strength did not increase (${beforeStrength} -> ${afterStrength})`);
await shot('upgrades');

await page.click('[data-tab="pets"]');
await page.waitForTimeout(350);
await page.click('[data-act="egg-wood"]');
await page.waitForTimeout(400);
const pets = await page.evaluate(() => ({
  petCount: window.__TIMBER__.petCount(),
  equipped: window.__TIMBER__.getState().equipped.length,
  owned: window.__TIMBER__.getState().pets.length,
}));
if (pets.owned < 1 || pets.equipped < 1 || pets.petCount < 1) {
  errors.push(`pet hatch failed ${JSON.stringify(pets)}`);
}
await shot('pets');

await page.click('#sheet-close');
await page.waitForTimeout(450);
if (await page.locator('#sheet').evaluate((el) => el.classList.contains('open'))) {
  await page.click('#sheet-close');
  await page.waitForTimeout(400);
}
await shot('gameplay');

await page.click('[data-tab="boss"]');
await page.waitForTimeout(300);
await page.click('[data-act="fight-0"]');
await page.waitForTimeout(900);
const fighting = await page.evaluate(() => document.querySelector('#boss-ui')?.hidden === false);
if (!fighting) errors.push('boss ui did not open');
await shot('boss');
await page.click('#retreat');
await page.waitForTimeout(400);

await page.click('[data-tab="prestige"]');
await page.waitForTimeout(400);
const prestigeText = await page.locator('#sheet-body').innerText();
if (!/Rebirth resets/i.test(prestigeText)) errors.push('prestige sheet missing explanation');
await shot('prestige');

const report = {
  probe,
  afterChop,
  afterStrength,
  pets,
  errors,
};
fs.writeFileSync('/tmp/timber-playtest.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
if (errors.length || afterChop.chops < 1) {
  process.exit(1);
}
