#!/usr/bin/env node
/**
 * Phase F — obsolete CSS detector.
 *
 * Checks the hand-written custom utilities and class selectors in
 * `src/styles.css` against the class names actually used in `src/`.
 * Tailwind utility classes are not listed here — only the project's own
 * `@utility` blocks, keyframes and bespoke selectors.
 *
 * Usage:
 *   node scripts/unused-css.mjs
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const CSS = join(SRC, "styles.css");

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, out);
    } else if (/\.(ts|tsx|css|html)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const cssText = readFileSync(CSS, "utf8");
const sourceText = walk(SRC)
  .filter((f) => f !== CSS)
  .map((f) => readFileSync(f, "utf8"))
  .join("\n");

// 1. @utility blocks
const utilityRe = /@utility\s+([a-zA-Z0-9_-]+)/g;
const utilities = [];
let m;
while ((m = utilityRe.exec(cssText))) utilities.push(m[1]);

// 2. bespoke class selectors defined outside @utility (e.g. .svg-pulse)
const classSelectorRe = /^\s*\.([a-zA-Z][a-zA-Z0-9_-]*)\s*(?:[,{])/gm;
const classes = new Set();
while ((m = classSelectorRe.exec(cssText))) classes.add(m[1]);

// 3. @keyframes names
const keyframeRe = /@keyframes\s+([a-zA-Z0-9_-]+)/g;
const keyframes = [];
while ((m = keyframeRe.exec(cssText))) keyframes.push(m[1]);

function used(name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\w-])${esc}(?![\\w-])`).test(sourceText);
}

console.log("=== @utility blocks ===");
for (const u of utilities) {
  console.log(`  ${used(u) ? "USED  " : "UNUSED"}  ${u}`);
}

console.log("=== bespoke class selectors ===");
for (const c of [...classes].sort()) {
  console.log(`  ${used(c) ? "USED  " : "UNUSED"}  .${c}`);
}

console.log("=== @keyframes ===");
for (const k of keyframes) {
  console.log(`  ${used(k) ? "USED  " : "UNUSED"}  ${k}`);
}

// 4. CSS custom properties defined in :root / .dark that are never referenced
const propDefs = [...cssText.matchAll(/^\s*(--[a-zA-Z0-9-]+)\s*:/gm)].map((x) => x[1]);
const unusedProps = [...new Set(propDefs)].filter((p) => {
  const esc = p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Count references excluding the definition itself.
  const hits = (sourceText.match(new RegExp(`var\\(\\s*${esc}[,)]`, "g")) ?? []).length;
  const cssUses = (cssText.match(new RegExp(`var\\(\\s*${esc}[,)]`, "g")) ?? []).length;
  return hits + cssUses === 0;
});
console.log("=== custom properties with no var() reference ===");
for (const p of unusedProps.sort()) console.log(`  ${p}`);
console.log(`  (${unusedProps.length} of ${new Set(propDefs).size})`);
