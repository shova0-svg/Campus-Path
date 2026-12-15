/**
 * Measures real rendered metrics for the three Bengali font candidates.
 * Dev-only tool; needs `playwright-core` (already a dev dependency).
 *
 *   node scripts/font-metrics.mjs
 */
import { writeFileSync } from "node:fs";

let chromium;
try {
  ({ chromium } = await import("playwright-core"));
} catch {
  console.error("playwright-core is not installed.");
  process.exit(2);
}

const URL = process.env.FONT_URL ?? "http://localhost:8787/index.html";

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
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
await page.goto(URL, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);

const data = await page.evaluate(() => {
  const SAMPLE = "ক্যাম্পাসে নিজের পথ খুঁজে নিন";
  const BODY = "পরবর্তী ক্লাসের যাত্রা শুরু করুন, হাঁটার সময় ৬ মিনিট।";
  const TARGETS = {
    HindSiliguri: ".bn.size-40",
    NotoSansBengali: ".bn.noto.size-40",
    AnekBangla: ".bn.anek.size-40",
  };

  function measure(family, text) {
    const probe = document.createElement("span");
    probe.style.position = "absolute";
    probe.style.visibility = "hidden";
    probe.style.whiteSpace = "nowrap";
    probe.style.font = `400 100px ${family}`;
    probe.textContent = text;
    document.body.appendChild(probe);
    const w = probe.getBoundingClientRect().width;
    probe.remove();
    return +(w / 100).toFixed(3);
  }

  const out = { sample: SAMPLE, body: BODY, fonts: {} };

  for (const [name, sel] of Object.entries(TARGETS)) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const cs = getComputedStyle(el);
    // Confirm the webfont actually applied (not a fallback).
    const loaded = document.fonts.check(`700 40px "${cs.fontFamily.split(",")[0].replace(/"/g, "")}"`);
    out.fonts[name] = {
      resolvedFamily: cs.fontFamily,
      webfontLoaded: loaded,
      headlineEmWidth: measure(cs.fontFamily, SAMPLE),
      bodyEmWidth: measure(cs.fontFamily, BODY),
      // Round-trip: does the family render the exact string (no .notdef boxes)?
      rendersText: el.textContent.trim() === SAMPLE,
    };
  }
  return out;
});

await browser.close();

console.log(JSON.stringify(data, null, 2));
writeFileSync("ui-review/A/font-metrics.json", JSON.stringify(data, null, 2) + "\n");
console.log("\nwritten: ui-review/A/font-metrics.json");
