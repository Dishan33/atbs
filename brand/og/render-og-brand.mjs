// Renders brand/og/og-image-brand.html to assets/og-image-brand.jpg (1200×630 JPEG) with headless Chromium.
// Usage: node brand/og/render-og-brand.mjs
//   PLAYWRIGHT_CORE=/path/to/node_modules/playwright-core  (defaults to the repo's own, then /workspace/pw-verify)
//   CHROME_PATH=/path/to/chrome                             (optional; else Playwright's bundled Chromium)
import { readFile, writeFile, stat, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const out = path.join(root, 'assets/og-image-brand.jpg');

const candidates = [process.env.PLAYWRIGHT_CORE, path.join(root, 'node_modules/playwright-core'), '/workspace/pw-verify/node_modules/playwright-core'].filter(Boolean);
const pw = candidates.find(p => existsSync(p));
if (!pw) throw new Error('playwright-core not found; set PLAYWRIGHT_CORE');
const { chromium } = await import(pathToFileURL(path.join(pw, 'index.mjs')).href).catch(() => import(pathToFileURL(path.join(pw, 'index.js')).href));

// The wordmark comes from the brand file, so the card always matches the header logo.
const svg = (await readFile(path.join(root, 'assets/igknow-wordmark-inline.svg'), 'utf8')).trim();
const template = await readFile(path.join(here, 'og-image-brand.html'), 'utf8');
if (!template.includes('<!-- wordmark -->')) throw new Error('og-image-brand.html: missing <!-- wordmark --> placeholder');
const html = template.replace('<!-- wordmark -->', svg);
const tmp = path.join(here, '.og-image-brand.render.html');
await writeFile(tmp, html);

let browser;
try {
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(tmp).href);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out, type: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: 1200, height: 630 } });
} finally {
  await browser?.close();
  await rm(tmp, { force: true });
}
const { size } = await stat(out);
if (size > 300_000) throw new Error(`${out} is ${size} bytes (limit 300000)`);
console.log(`Wrote ${path.relative(root, out)} (${(size / 1024).toFixed(1)} KB)`);
