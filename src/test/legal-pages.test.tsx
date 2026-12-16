/**
 * Phase F — the public legal pages.
 *
 * The landing footer and the About screen both linked to /privacy and
 * /terms, but neither route existed, so the links 404'd. These assert that
 * the routes are registered and that the pages carry the SEO the sitemap
 * promises for them.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import { legalHead } from "@/components/brand/legal-head";

const ROOT = resolve(import.meta.dirname, "..", "..");

describe("public legal pages", () => {
  it("registers both routes", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    for (const path of ["/privacy", "/terms"]) {
      const matches = router.matchRoutes(path);
      // A route that does not exist falls back to the root, so the last match
      // would be the root route id instead of a page of its own.
      expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
      expect(matches.at(-1)?.routeId).toContain(path.slice(1));
    }
  });

  it("links to both pages from the landing footer and the About screen", () => {
    const landing = readFileSync(resolve(ROOT, "src", "lib", "landing-copy.ts"), "utf8");
    expect(landing).toContain('href: "/privacy"');
    expect(landing).toContain('href: "/terms"');

    const about = readFileSync(resolve(ROOT, "src", "routes", "settings.about.tsx"), "utf8");
    expect(about).toContain('href="/privacy"');
    expect(about).toContain('href="/terms"');
  });

  it("gives each page its own canonical link and og:url", () => {
    const privacy = legalHead("Privacy policy", "d", "/privacy");
    const terms = legalHead("Terms of use", "d", "/terms");
    expect(privacy.links[0]?.href).toBe("https://campus-path-chi.vercel.app/privacy");
    expect(terms.links[0]?.href).toBe("https://campus-path-chi.vercel.app/terms");
    const privacyUrl = privacy.meta.find((m) => m.property === "og:url");
    const termsUrl = terms.meta.find((m) => m.property === "og:url");
    expect(privacyUrl?.content).toBe("https://campus-path-chi.vercel.app/privacy");
    expect(termsUrl?.content).toBe("https://campus-path-chi.vercel.app/terms");
  });

  it("keeps both pages indexable", () => {
    for (const path of ["/privacy", "/terms"]) {
      const head = legalHead("t", "d", path);
      const robots = head.meta.find((m) => m.name === "robots");
      expect(robots?.content).toBe("index, follow");
    }
  });

  it("does not block the legal pages in robots.txt", () => {
    const robots = readFileSync(resolve(ROOT, "public", "robots.txt"), "utf8");
    expect(robots).not.toMatch(/^Disallow: \/privacy$/m);
    expect(robots).not.toMatch(/^Disallow: \/terms$/m);
  });
});
