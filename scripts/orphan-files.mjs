#!/usr/bin/env node
/**
 * Phase F — orphan file detector.
 *
 * Finds `.tsx`/`.ts` files under `src/` that nothing imports.
 * Handles the `@/` path alias and relative imports. Route files, entry
 * points, tests and the vendored shadcn/ui library are excluded.
 *
 * Usage:
 *   node scripts/orphan-files.mjs
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

const files = walk(SRC);
const byPath = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));

/** Resolve an import specifier to a project-relative module id. */
function resolveSpec(spec, importer) {
  let abs;
  if (spec.startsWith("@/")) abs = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) abs = resolve(dirname(importer), spec);
  else return null; // bare package specifier
  return relative(SRC, abs).replace(/\\/g, "/").replace(/\.(ts|tsx)$/, "");
}

const imported = new Set();
for (const [other, text] of byPath) {
  const re = /(?:from\s+|import\s*\()\s*["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(text))) {
    const id = resolveSpec(m[1], other);
    if (id) imported.add(id);
  }
}

const orphans = [];
for (const file of files) {
  const rel = relative(SRC, file).replace(/\\/g, "/");
  if (rel.startsWith("routes/")) continue;
  if (rel.startsWith("integrations/")) continue;
  if (rel.startsWith("test/")) continue;
  if (rel.startsWith("components/ui/")) continue; // vendored shadcn/ui library
  if (rel === "routeTree.gen.ts") continue;
  if (rel.endsWith(".d.ts")) continue;
  // Entry points referenced from the HTML / route tree.
  if (["router.tsx", "server.ts", "start.ts", "main.tsx"].includes(rel)) continue;

  const id = rel.replace(/\.(ts|tsx)$/, "");
  if (!imported.has(id)) orphans.push(rel);
}

console.log(`=== orphan files (${orphans.length}) ===`);
for (const o of orphans.sort()) console.log(`  ${o}`);
