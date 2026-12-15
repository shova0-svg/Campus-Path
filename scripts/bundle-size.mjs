/**
 * Reports the client bundle size for a build, so each phase can be compared
 * against the previous one.
 *
 *   npm run build && node scripts/bundle-size.mjs
 *
 * Writes `ui-review/bundle-size.json` (gitignored) and prints a summary.
 * Pass `--baseline <file>` to diff against a previously written report.
 */
import { readdirSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const OUT = "ui-review/bundle-size.json";

// The Vercel/Nitro build writes client assets to .vercel/output/static;
// a plain `vite build` writes them to dist. Detect whichever exists.
const CANDIDATES = ["dist", ".vercel/output/static"];
const DIST = CANDIDATES.find((d) => existsSync(join(d, "assets")) || existsSync(join(d, "index.html")));

if (!DIST) {
  console.error(
    "No build output found (looked in " + CANDIDATES.join(", ") + "). Run `npm run build` first.",
  );
  process.exit(2);
}

const gzipSize = (buf) => {
  // Node has no built-in gzip size API for a buffer without compressing it,
  // so compress once with zlib to get the real transferred size.
  const zlib = require("node:zlib");
  return zlib.gzipSync(buf, { level: 9 }).length;
};

const { createRequire } = await import("node:module");
const require = createRequire(import.meta.url);

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push({ path: full, size: st.size });
  }
  return out;
}

const files = walk(DIST).filter((f) => /\.(js|mjs|css|woff2|html)$/.test(f.path));

const groups = { js: [], css: [], woff2: [], html: [] };
for (const f of files) {
  const ext = f.path.split(".").pop();
  const key = ext === "mjs" ? "js" : ext;
  groups[key].push({ ...f, gzip: gzipSize(readFileSync(f.path)) });
}

function total(list) {
  return {
    raw: list.reduce((a, b) => a + b.size, 0),
    gzip: list.reduce((a, b) => a + b.gzip, 0),
    count: list.length,
  };
}

// The entry chunk is what a first-time visitor downloads before any route code.
const entry = groups.js.find((f) => /index-[^/]+\.js$/.test(f.path));

const report = {
  builtAt: new Date().toISOString(),
  entry: entry ? { path: entry.path, raw: entry.size, gzip: entry.gzip } : null,
  totals: {
    js: total(groups.js),
    css: total(groups.css),
    fonts: total(groups.woff2),
    html: total(groups.html),
  },
  largestJs: groups.js
    .sort((a, b) => b.gzip - a.gzip)
    .slice(0, 12)
    .map((f) => ({
      file: f.path.replace(DIST + "/", ""),
      raw: f.size,
      gzip: f.gzip,
    })),
};

const kb = (n) => (n / 1024).toFixed(1) + " KB";
const pct = (a, b) => (b === 0 ? 0 : (((a - b) / b) * 100).toFixed(1) + "%");

console.log("=== client bundle ===");
if (report.entry) {
  console.log(
    `entry  ${report.entry.path.replace(DIST + "/", "")}  raw ${kb(report.entry.raw)}  gzip ${kb(report.entry.gzip)}`,
  );
}
console.log(
  `js     ${report.totals.js.count} files  raw ${kb(report.totals.js.raw)}  gzip ${kb(report.totals.js.gzip)}`,
);
console.log(
  `css    ${report.totals.css.count} files  raw ${kb(report.totals.css.raw)}  gzip ${kb(report.totals.css.gzip)}`,
);
console.log(
  `fonts  ${report.totals.fonts.count} files  raw ${kb(report.totals.fonts.raw)}  gzip ${kb(report.totals.fonts.gzip)}`,
);

const baselineArg = process.argv.indexOf("--baseline");
if (baselineArg > -1 && process.argv[baselineArg + 1]) {
  const basePath = process.argv[baselineArg + 1];
  if (existsSync(basePath)) {
    const base = JSON.parse(readFileSync(basePath, "utf8"));
    console.log("\n=== diff vs baseline ===");
    const rows = [
      ["entry gzip", base.entry?.gzip ?? 0, report.entry?.gzip ?? 0],
      ["js gzip", base.totals.js.gzip, report.totals.js.gzip],
      ["css gzip", base.totals.css.gzip, report.totals.css.gzip],
      ["fonts gzip", base.totals.fonts.gzip, report.totals.fonts.gzip],
    ];
    for (const [label, before, after] of rows) {
      const sign = after > before ? "+" : "";
      console.log(
        `${label.padEnd(14)} ${kb(before)} -> ${kb(after)}  ${sign}${kb(after - before)} (${pct(after, before)})`,
      );
    }
  } else {
    console.log(`\nbaseline not found: ${basePath}`);
  }
}

writeFileSync(OUT, JSON.stringify(report, null, 2) + "\n");
console.log(`\nwritten: ${OUT}`);
