import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildManifest,
  stampWorkerVersion,
  SHELL_KEY,
  SHELL_ROUTES,
} from "../../scripts/generate-precache-manifest.mjs";

/**
 * The precache manifest is what makes the installed app open with no internet.
 * A file missing from it is a blank screen on a phone in airplane mode, so the
 * generator's rules are tested directly rather than only through a build.
 */
describe("precache manifest generation", () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "precache-"));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  function write(rel: string, contents = "x") {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, contents);
  }

  it("lists the hashed chunks, fonts, icons and images the app needs", () => {
    write("assets/index-abc123.js");
    write("assets/styles-def456.css");
    write("assets/QRScannerDialog-789.js");
    write("fonts/inter-latin.woff2");
    write("fonts/noto-bangla-bengali.woff2");
    write("icons/icon-192.png");
    write("brand/campus-path-icon.svg");
    write("rpi-campus-3d.jpg");
    write("manifest.webmanifest");

    const manifest = buildManifest(dir);

    expect(manifest.assets).toContain("/assets/index-abc123.js");
    expect(manifest.assets).toContain("/assets/styles-def456.css");
    expect(manifest.assets).toContain("/assets/QRScannerDialog-789.js");
    expect(manifest.assets).toContain("/fonts/inter-latin.woff2");
    expect(manifest.assets).toContain("/fonts/noto-bangla-bengali.woff2");
    expect(manifest.assets).toContain("/icons/icon-192.png");
    expect(manifest.assets).toContain("/rpi-campus-3d.jpg");
    expect(manifest.assets).toContain("/manifest.webmanifest");
  });

  it("never lists the service worker or the manifest itself", () => {
    write("sw.js");
    write("precache-manifest.json");
    write("assets/index-abc123.js");

    const manifest = buildManifest(dir);

    // A cached sw.js would let an old worker answer for a new one, so it has to
    // stay out of the list.
    expect(manifest.assets).not.toContain("/sw.js");
    expect(manifest.assets).not.toContain("/precache-manifest.json");
  });

  it("leaves out source maps and files the app does not need to run", () => {
    write("assets/index-abc123.js");
    write("assets/index-abc123.js.map");
    write("robots.txt");
    write("og-image.png");

    const manifest = buildManifest(dir);

    expect(manifest.assets).not.toContain("/assets/index-abc123.js.map");
    expect(manifest.assets).not.toContain("/robots.txt");
    expect(manifest.assets).not.toContain("/og-image.png");
  });

  it("ignores files that are not needed to boot the app", () => {
    write("assets/index-abc123.js");
    write("some-debug.txt");
    write("notes.md");

    const manifest = buildManifest(dir);

    expect(manifest.assets).toEqual(["/assets/index-abc123.js"]);
  });

  it("walks nested directories", () => {
    write("assets/deep/nested/chunk.js");

    expect(buildManifest(dir).assets).toContain("/assets/deep/nested/chunk.js");
  });

  it("gives the same version for identical content and a new one when anything changes", () => {
    write("assets/index-abc123.js", "one");
    const first = buildManifest(dir);

    write("assets/index-abc123.js", "one");
    expect(buildManifest(dir).version).toBe(first.version);

    // A renamed chunk must produce a new version, or clients would keep a cache
    // that points at filenames the new build no longer serves.
    fs.rmSync(path.join(dir, "assets/index-abc123.js"));
    write("assets/index-zzz999.js", "one");
    expect(buildManifest(dir).version).not.toBe(first.version);
  });

  it("changes version when a file's contents change but its name does not", () => {
    write("assets/index-abc123.js", "one");
    const first = buildManifest(dir);

    write("assets/index-abc123.js", "two");
    expect(buildManifest(dir).version).not.toBe(first.version);
  });

  it("names the shell and the routes whose HTML is precached", () => {
    write("assets/index-abc123.js");
    const manifest = buildManifest(dir);

    expect(manifest.shell).toBe(SHELL_KEY);
    expect(manifest.shellRoutes).toEqual(SHELL_ROUTES);
    // `/` is the generic shell, so it has to come first.
    expect(manifest.shellRoutes[0]).toBe("/");
  });

  it("reports the byte total so the precache budget can be checked", () => {
    write("assets/index-abc123.js", "x".repeat(1000));

    const manifest = buildManifest(dir);

    expect(manifest.bytes).toBe(1000);
    expect(manifest.count).toBe(1);
  });

  it("sorts assets so the same build always produces the same file", () => {
    write("assets/zzz.js");
    write("assets/aaa.js");
    write("assets/mmm.js");

    expect(buildManifest(dir).assets).toEqual([
      "/assets/aaa.js",
      "/assets/mmm.js",
      "/assets/zzz.js",
    ]);
  });
});

describe("service worker build stamping", () => {
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "stamp-"));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("writes the build version into the built worker", () => {
    // A browser installs a new worker only when sw.js changes bytes. Without
    // this, a deploy that renamed chunks would never reach an installed app.
    fs.writeFileSync(path.join(dir, "sw.js"), 'const BUILD_VERSION = "dev";\n');

    expect(stampWorkerVersion(dir, "abc123def456")).toBe(true);
    expect(fs.readFileSync(path.join(dir, "sw.js"), "utf8")).toContain(
      'const BUILD_VERSION = "abc123def456";',
    );
  });

  it("changes the worker bytes so the browser sees an update", () => {
    fs.writeFileSync(path.join(dir, "sw.js"), 'const BUILD_VERSION = "dev";\n');
    stampWorkerVersion(dir, "first");
    const afterFirst = fs.readFileSync(path.join(dir, "sw.js"), "utf8");

    stampWorkerVersion(dir, "second");
    const afterSecond = fs.readFileSync(path.join(dir, "sw.js"), "utf8");

    expect(afterSecond).not.toBe(afterFirst);
  });

  it("is idempotent for the same version", () => {
    fs.writeFileSync(path.join(dir, "sw.js"), 'const BUILD_VERSION = "dev";\n');
    stampWorkerVersion(dir, "abc123def456");
    const once = fs.readFileSync(path.join(dir, "sw.js"), "utf8");

    expect(stampWorkerVersion(dir, "abc123def456")).toBe(false);
    expect(fs.readFileSync(path.join(dir, "sw.js"), "utf8")).toBe(once);
  });

  it("reports when there is no worker to stamp", () => {
    expect(stampWorkerVersion(dir, "abc123def456")).toBe(false);
  });
});
