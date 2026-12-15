/**
 * Captures the Phase A style tile as PNG images for review.
 * Dev-only; needs `playwright-core` (already a dev dependency).
 *
 *   node scripts/style-tile-shot.mjs
 */
import { mkdirSync } from "node:fs";

let chromium;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  console.error("playwright-core is not installed.");
  process.exit(2);
}

const URL = process.env.TILE_URL ?? "http://localhost:8788/style-tile.html";
const OUT = "docs/design/preview";
mkdirSync(OUT, { recursive: true });

async function launch() {
  const options = { headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage"] };
  try {
    return await chromium.launch(options);
  } catch {
    for (const channel of ["chrome", "msedge"]) {
      try {
        return await chromium.launch({ ...options, channel });
      } catch {
        /* next */
      }
    }
    throw new Error("No browser available. Run: npx playwright install chromium");
  }
}

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1200 } });
await page.goto(URL, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);

await page.screenshot({ path: `${OUT}/style-tile-full.png`, fullPage: true });

const sections = [
  [".dark-panel", "style-tile-dark.png"],
  [".shell", "style-tile-shell.png"],
  [".swatches", "style-tile-palette.png"],
];

for (const [sel, file] of sections) {
  const locator = page.locator(sel).first();
  if ((await locator.count()) === 0) continue;
  // Bring the section into view, then measure it relative to the viewport.
  await locator.scrollIntoViewIfNeeded();
  await page.waitForTimeout(120);
  const box = await locator.boundingBox();
  if (!box) continue;
  const vp = page.viewportSize();
  const x = Math.max(0, Math.round(box.x) - 24);
  const y = Math.max(0, Math.round(box.y) - 24);
  const width = Math.min(vp.width - x, Math.round(box.width) + 48);
  const height = Math.min(vp.height - y, Math.round(box.height) + 48);
  if (width <= 0 || height <= 0) continue;
  await page.screenshot({ path: `${OUT}/${file}`, clip: { x, y, width, height } });
}

const height = await page.evaluate(() => document.body.scrollHeight);
await browser.close();
console.log(`captured to ${OUT}/ — full page height ${height}px`);
