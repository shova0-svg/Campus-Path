#!/usr/bin/env node
/**
 * Phase F — dead code finder.
 *
 * Reports two things:
 *  1. Source files under `src/` that nothing imports (and that are not a
 *     route entry point, which the router reaches by path).
 *  2. Exported symbols that nothing imports.
 *
 * It is a text-level scan, so it over-reports rather than under-reports: a
 * symbol used only through a template string or a dynamic import will be
 * listed. Every candidate needs a look before it is deleted.
 *
 * Usage:
 *   node scripts/dead-code.mjs
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");

/** Route files are reached by path, not by import. */
const ROUTE_FILES = new Set([
  "__root.tsx",
  "index.tsx",
  "auth.tsx",
  "reset-password.tsx",
  "cr.tsx",
  "right-now.tsx",
  "student.tsx",
  "teachers.tsx",
  "updates.tsx",
  "settings.tsx",
  "settings.about.tsx",
  "settings.appearance.tsx",
  "settings.class.tsx",
  "settings.notifications.tsx",
  "settings.profile.tsx",
  "shop.tsx",
  "shop.index.tsx",
  "shop.my.tsx",
  "shop.new.tsx",
  "shop.inbox.tsx",
  "shop.requests.tsx",
  "shop.wishlist.tsx",
  "shop.$productId.tsx",
]);

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "test" || entry === "integrations") continue;
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(SRC);

// Every file's text, concatenated, is the corpus we search for usage in.
const corpus = files.map((f) => ({ file: f, text: readFileSync(f, "utf8") }));
const allText = corpus.map((c) => c.text).join("\n") + "\n" + readFileSync(join(ROOT, "scripts", "phase-e-lighthouse.mjs"), "utf8");

// ---- 1. Files nothing imports -----------------------------------------
const importPaths = new Set();
for (const { text } of corpus) {
  const re = /from\s+["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(text))) importPaths.add(m[1]);
  const re2 = /import\s*\(\s*["']([^"']+)["']\s*\)/g;
  while ((m = re2.exec(text))) importPaths.add(m[1]);
}

const unusedFiles = [];
for (const { file } of corpus) {
  const rel = relative(SRC, file).replace(/\\/g, "/");
  if (rel.startsWith("test/")) continue;
  if (rel.startsWith("integrations/")) continue;
  if (rel === "routeTree.gen.ts") continue;
  if (rel.startsWith("routes/") && ROUTE_FILES.has(rel.slice("routes/".length))) continue;

  const base = rel.replace(/\.(ts|tsx)$/, "");
  const imported = [...importPaths].some((p) => {
    const clean = p.replace(/^@\//, "").replace(/^\.\.\//, "").replace(/^\.\//, "");
    return clean === base || clean === base.replace(/\/index$/, "") || p.endsWith("/" + base);
  });
  if (!imported) {
    // Double-check by searching for the bare filename anywhere.
    const stem = base.split("/").pop();
    const mentioned = allText.includes(`"${stem}"`) || allText.includes(`'${stem}'`);
    if (!mentioned) unusedFiles.push(rel);
  }
}

// ---- 2. Exports nothing imports ----------------------------------------
const unusedExports = [];
for (const { file, text } of corpus) {
  const rel = relative(SRC, file).replace(/\\/g, "/");
  if (rel.startsWith("integrations/")) continue;

  const exportRe = /export\s+(?:async\s+)?(?:const|let|var|function|class|type|interface|enum)\s+([A-Za-z0-9_$]+)/g;
  let m;
  while ((m = exportRe.exec(text))) {
    const name = m[1];
    if (/^[A-Z_]+$/.test(name) && name.length < 3) continue; // env-ish

    // Count uses outside this file.
    let uses = 0;
    for (const other of corpus) {
      if (other.file === file) continue;
      const re = new RegExp(`\\b${name.replace(/\$/g, "\\$")}\\b`, "g");
      const hits = other.text.match(re);
      if (hits) uses += hits.length;
    }
    // Also count uses inside the file beyond the declaration itself.
    if (uses === 0) {
      const selfUses = (text.match(new RegExp(`\\b${name.replace(/\$/g, "\\$")}\\b`, "g")) ?? []).length;
      if (selfUses <= 1) {
        unusedExports.push({ file: rel, name });
      }
    }
  }
}

console.log(`=== files nothing imports (${unusedFiles.length}) ===`);
for (const f of unusedFiles) console.log(`  ${f}`);

console.log(`\n=== exports nothing imports (${unusedExports.length}) ===`);
for (const e of unusedExports) console.log(`  ${e.file}  ${e.name}`);
