/**
 * Phase E Lighthouse runner.
 *
 * Scores the public landing page and the sign-in screen on mobile and
 * desktop, and writes one JSON report per profile to
 * `ui-review/E/lighthouse/`.
 *
 * Usage:
 *   BASE_URL=http://localhost:4180 node scripts/phase-e-lighthouse.mjs
 */
import { mkdir, writeFile } from "node:fs/promises";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

const BASE = process.env.BASE_URL ?? "http://localhost:4180";
const OUT_DIR = "ui-review/E/lighthouse";
const CHROME =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

const PROFILES = [
  {
    name: "landing-mobile",
    path: "/",
    formFactor: "mobile",
    width: 390,
    height: 844,
    dpr: 2,
  },
  {
    name: "landing-desktop",
    path: "/",
    formFactor: "desktop",
    width: 1440,
    height: 900,
    dpr: 1,
  },
  {
    name: "auth-mobile",
    path: "/auth",
    formFactor: "mobile",
    width: 390,
    height: 844,
    dpr: 2,
  },
  {
    name: "auth-desktop",
    path: "/auth",
    formFactor: "desktop",
    width: 1440,
    height: 900,
    dpr: 1,
  },
];

await mkdir(OUT_DIR, { recursive: true });

const summary = [];

for (const p of PROFILES) {
  const url = `${BASE}${p.path}`;
  const out = `${OUT_DIR}/${p.name}.json`;

  const args = [
    url,
    "--output=json",
    `--output-path=${out}`,
    "--chrome-flags=--headless=new --no-sandbox",
    "--quiet",
  ];

  if (p.formFactor === "desktop") {
    // Lighthouse's desktop preset applies the desktop CPU/network model and
    // scoring curve. Without it, desktop runs are scored with the desktop
    // metric weights but the mobile throttling profile, which understates
    // desktop performance and makes the two profiles incomparable.
    args.push("--preset=desktop");
  } else {
    args.push(
      "--form-factor=mobile",
      "--screenEmulation.mobile=true",
      `--screenEmulation.width=${p.width}`,
      `--screenEmulation.height=${p.height}`,
      `--screenEmulation.deviceScaleFactor=${p.dpr}`,
    );
  }

  process.stdout.write(`lighthouse ${p.name} (${url}) ... `);
  try {
    await run("npx", ["lighthouse", ...args], {
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, CHROME_PATH: CHROME },
    });
  } catch (err) {
    // Lighthouse exits non-zero when a category scores below 1.
    if (!err.stdout && !err.stderr) throw err;
  }

  const { readFile } = await import("node:fs/promises");
  const report = JSON.parse(await readFile(out, "utf8"));
  const cats = report.categories;
  const row = {
    profile: p.name,
    performance: Math.round(cats.performance.score * 100),
    accessibility: Math.round(cats.accessibility.score * 100),
    bestPractices: Math.round(cats["best-practices"].score * 100),
    seo: Math.round(cats.seo.score * 100),
    lcp: report.audits["largest-contentful-paint"]?.displayValue ?? "n/a",
    cls: report.audits["cumulative-layout-shift"]?.displayValue ?? "n/a",
    tbt: report.audits["total-blocking-time"]?.displayValue ?? "n/a",
    fcp: report.audits["first-contentful-paint"]?.displayValue ?? "n/a",
  };
  summary.push(row);
  console.log(
    `perf ${row.performance} a11y ${row.accessibility} bp ${row.bestPractices} seo ${row.seo} | LCP ${row.lcp}`,
  );

  // Record the failing audit ids so the report can be honest about them.
  const failed = Object.values(report.audits)
    .filter((a) => a.score !== null && a.score < 1 && a.scoreDisplayMode !== "informative")
    .map((a) => `${a.id}(${a.score})`);
  if (failed.length) console.log(`   failing audits: ${failed.join(", ")}`);
}

await writeFile(
  `${OUT_DIR}/summary.json`,
  JSON.stringify({ base: BASE, at: new Date().toISOString(), profiles: summary }, null, 2),
);

console.log("\n=== Phase E Lighthouse ===");
for (const r of summary) {
  console.log(
    `${r.profile.padEnd(16)} perf ${String(r.performance).padStart(3)} | a11y ${String(r.accessibility).padStart(3)} | bp ${String(r.bestPractices).padStart(3)} | seo ${String(r.seo).padStart(3)} | LCP ${r.lcp} | CLS ${r.cls} | TBT ${r.tbt}`,
  );
}
