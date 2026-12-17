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
for (let i = 0; i < 40; i++) {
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
await page.waitForTimeout(500);
const touch = await page.evaluate(() => {
  const read = (sel) => getComputedStyle(document.querySelector(sel)).touchAction;
  return {
    chop: read('#chop'),
    burst: read('#burst'),
    retreat: read('#retreat'),
    dock: read('#dock button'),
    canvas: read('#view'),
    sheet: read('#sheet-body'),
    body: getComputedStyle(document.body).touchAction,
    scale: window.visualViewport ? window.visualViewport.scale : 1,
  };
});
for (const [name, value] of Object.entries(touch)) {
  if (name === 'sheet') {
    if (value !== 'pan-y') errors.push(`sheet touch-action ${value}`);
    continue;
  }
  if (name === 'body') {
    if (value !== 'manipulation') errors.push(`body touch-action ${value}`);
    continue;
  }
  if (name === 'scale') continue;
  if (value === 'auto' || (value !== 'none' && value !== 'manipulation')) {
    errors.push(`${name} touch-action ${value}`);
  }
}
const beforeScale = touch.scale;
for (let i = 0; i < 10; i++) {
  await page.locator('#burst').dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
  await page.locator('#burst').dispatchEvent('touchend');
  await page.waitForTimeout(40);
}
await page.waitForTimeout(200);
const afterBurst = await page.evaluate(() => ({
  scale: window.visualViewport ? window.visualViewport.scale : 1,
  fighting: document.querySelector('#boss-ui')?.hidden === false,
}));
if (!afterBurst.fighting) errors.push('boss ui did not open');
if (Math.abs(afterBurst.scale - beforeScale) > 0.01 || afterBurst.scale !== 1) {
  errors.push(`viewport scale changed ${beforeScale} -> ${afterBurst.scale}`);
}
await shot('boss');
await page.locator('#retreat').dispatchEvent('pointerdown', { button: 0, pointerId: 1 });
await page.waitForTimeout(400);

const box = await page.locator('canvas').boundingBox();
const originX = box.x + box.width * 0.5;
const originY = box.y + box.height * 0.55;
const beforeNudge = await page.evaluate(() => window.__TIMBER__.pos());
await page.mouse.move(originX, originY);
await page.mouse.down();
await page.mouse.move(originX + 8, originY);
await page.waitForTimeout(220);
const afterTiny = await page.evaluate(() => window.__TIMBER__.pos());
await page.mouse.move(originX + 78, originY, { steps: 6 });
await page.waitForTimeout(650);
const afterFull = await page.evaluate(() => window.__TIMBER__.pos());
await page.mouse.up();
await page.waitForTimeout(250);
const nudge = {
  tinyShift: Math.hypot(afterTiny.x - beforeNudge.x, afterTiny.z - beforeNudge.z),
  fullShift: Math.hypot(afterFull.x - beforeNudge.x, afterFull.z - beforeNudge.z),
};
if (nudge.tinyShift > 0.2) errors.push(`deadzone too sensitive ${nudge.tinyShift}`);
if (nudge.fullShift < 0.45) errors.push(`full drag did not move ${nudge.fullShift}`);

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
  touch,
  nudge,
  errors,
};
fs.writeFileSync('/tmp/timber-playtest.json', JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
if (errors.length || afterChop.chops < 1) {
  process.exit(1);
}
