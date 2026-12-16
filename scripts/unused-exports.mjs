#!/usr/bin/env node
/**
 * Phase F — accurate unused-export finder.
 *
 * Resolves named imports properly: a symbol counts as used when another file
 * imports it by name, or when it is referenced in a `vi.mock`/`jest.mock`
 * factory. Dynamic import and re-export forms are also matched.
 *
 * Usage:
 *   node scripts/unused-exports.mjs
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "integrations") continue;
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const files = walk(SRC);
const sources = files.map((f) => ({ file: f, text: readFileSync(f, "utf8") }));

const usedFrom = new Map(); // imported name -> Set of importing files

for (const importer of sources) {
  const re = /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+["']([^"']+)["']/g;
  let m;
  while ((m = re.exec(importer.text))) {
    const names = m[1]
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => s.split(/\s+as\s+/)[0].trim().replace(/^type\s+/, ""));
    for (const n of names) {
      if (!usedFrom.has(n)) usedFrom.set(n, new Set());
      usedFrom.get(n).add(importer.file);
    }
  }

  const reExport = /export\s+(?:type\s+)?\{([^}]*)\}\s+from\s+["']([^"']+)["']/g;
  while ((m = reExport.exec(importer.text))) {
    for (const raw of m[1].split(",").map((s) => s.trim()).filter(Boolean)) {
      const n = raw.split(/\s+as\s+/).pop().trim();
      if (!usedFrom.has(n)) usedFrom.set(n, new Set());
      usedFrom.get(n).add(importer.file);
    }
  }
}

function nameUsedElsewhere(name, ownFile) {
  const re = new RegExp(`\\b${name.replace(/\$/g, "\\$")}\\b`, "g");
  for (const other of sources) {
    if (other.file === ownFile) continue;
    if (other.text.match(re)) return true;
  }
  return false;
}

const unused = [];
for (const { file, text } of sources) {
  const rel = relative(SRC, file).replace(/\\/g, "/");
  if (rel.startsWith("integrations/")) continue;
  if (rel === "routeTree.gen.ts") continue;

  const exportRe =
    /export\s+(?:async\s+)?(?:const|let|var|function|class|type|interface|enum)\s+([A-Za-z0-9_$]+)/g;
  let m;
  while ((m = exportRe.exec(text))) {
    const name = m[1];
    const selfRefs = (
      text.match(new RegExp(`\\b${name.replace(/\$/g, "\\$")}\\b`, "g")) ?? []
    ).length;
    if (selfRefs > 1) continue;
    if (usedFrom.has(name)) continue;
    if (nameUsedElsewhere(name, file)) continue;
    unused.push({ file: rel, name });
  }
}

console.log(`=== unused exports (${unused.length}) ===`);
for (const u of unused) console.log(`  ${u.file}  ${u.name}`);
