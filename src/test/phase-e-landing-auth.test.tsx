/**
 * Phase E — landing page, auth screen, SEO and the standalone-PWA redirect.
 *
 * These assert observable behaviour: the approved copy is rendered, the
 * legacy brand strings are gone, the landing page carries the right SEO
 * metadata, and the standalone redirect only fires after mount.
 */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { LandingPage } from "@/components/sohoj/LandingPage";
import { landingCopy, LANDING_COPY } from "@/lib/landing-copy";
import { landingJsonLd, SITE_DESCRIPTION } from "@/lib/seo";

const ROOT = resolve(__dirname, "..", "..");

// The landing page links into the app; the router context is not what these
// tests are about.
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: { children: React.ReactNode; to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

describe("landing copy", () => {
  it("carries the approved English hero copy verbatim", () => {
    const en = landingCopy("en");
    expect(en.hero.eyebrow).toBe("For polytechnic students in Bangladesh");
    expect(en.hero.headline).toBe("Find your way on campus.");
    expect(en.hero.headlineBangla).toBe("ক্যাম্পাসে নিজের পথ খুঁজে নিন");
    expect(en.hero.primaryCta).toBe("Continue with Google");
    expect(en.hero.secondaryCta).toBe("See the app");
    expect(en.hero.trust).toEqual([
      // "Works offline" on its own was untrue: the app did not open at all with
      // the network off. The claim now carries the condition it depends on.
      "Works offline after one online visit",
      "Installs like an app",
      "Bangla + English",
      "Free for students",
    ]);
  });

  it("does not claim offline support without saying a first online visit is needed", () => {
    for (const lang of ["en", "bn"] as const) {
      const copy = landingCopy(lang);
      const offlineBadge = copy.hero.trust[0];
      const offlineFeature = copy.features.items.find((item) => item.id === "offline");
      const offlineFaq = copy.faq.items.find((item) => item.id === "offline");

      // The app cannot be installed from nothing, so every place that promises
      // offline use has to name that condition.
      expect(offlineBadge).toMatch(/online|অনলাইন/);
      expect(offlineFeature?.body).toMatch(/internet|ইন্টারনেট/);
      expect(offlineFaq?.answer).toMatch(/internet|ইন্টারনেট/);
    }
  });

  it("carries the approved Bangla hero copy verbatim", () => {
    const bn = landingCopy("bn");
    expect(bn.hero.eyebrow).toBe("বাংলাদেশের পলিটেকনিক শিক্ষার্থীদের জন্য");
    expect(bn.hero.primaryCta).toBe("Google দিয়ে শুরু করুন");
    expect(bn.hero.secondaryCta).toBe("অ্যাপটি দেখুন");
  });

  it("states availability honestly — one institute, no user counts", () => {
    for (const lang of ["en", "bn"] as const) {
      const copy = landingCopy(lang);
      expect(copy.availability.body).toMatch(/Rajshahi|রাজশাহী/);
      // No unverifiable social proof.
      expect(copy.availability.body).not.toMatch(/\d[\d,]*\s*(students|ইছে)/i);
    }
  });

  it("has all eight approved features in both languages", () => {
    expect(landingCopy("en").features.items.map((f) => f.id)).toEqual([
      "routine",
      "journey",
      "map",
      "teachers",
      "cr",
      "shop",
      "offline",
      "ai",
    ]);
    expect(landingCopy("bn").features.items).toHaveLength(8);
  });

  it("keeps the three how-it-works steps in both languages", () => {
    expect(landingCopy("en").howItWorks.steps).toHaveLength(3);
    expect(landingCopy("bn").howItWorks.steps).toHaveLength(3);
    expect(landingCopy("en").howItWorks.steps[0]?.title).toBe("Sign in with Google");
    expect(landingCopy("bn").howItWorks.steps[0]?.title).toBe("Google দিয়ে সাইন ইন করুন");
  });

  it("omits the unanswered price question from the FAQ", () => {
    const ids = landingCopy("en").faq.items.map((f) => f.id);
    expect(ids).not.toContain("price");
    expect(landingCopy("en").faq.items).toHaveLength(4);
  });

  it("exposes both languages with identical structure", () => {
    const en = landingCopy("en");
    const bn = landingCopy("bn");
    expect(Object.keys(bn)).toEqual(Object.keys(en));
    expect(bn.features.items).toHaveLength(en.features.items.length);
    expect(bn.faq.items).toHaveLength(en.faq.items.length);
    expect(Object.keys(LANDING_COPY)).toEqual(["en", "bn"]);
  });
});

describe("landing page", () => {
  it("renders the hero headline and both CTAs", () => {
    render(<LandingPage language="en" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Find your way on campus.");
    expect(screen.getAllByRole("button", { name: /Continue with Google/i }).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByRole("link", { name: "See the app" })).toBeTruthy();
  });

  it("renders the Bangla headline when the language is Bangla", () => {
    render(<LandingPage language="bn" />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "ক্যাম্পাসে নিজের পথ খুঁজে নিন",
    );
  });

  it("does not render the removed legacy brand strings", () => {
    const { container } = render(<LandingPage language="en" />);
    const html = container.innerHTML;
    expect(html).not.toContain("Development By Siratun Jannat Shova");
    expect(html).not.toContain("One sohoj path.");
  });

  it("renders the ten approved sections", () => {
    render(<LandingPage language="en" />);
    expect(screen.getByRole("heading", { name: "Find your way on campus." })).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Everything your day on campus needs" }),
    ).toBeTruthy();
    expect(screen.getByRole("heading", { name: "How it works" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "For CRs and admins" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Where it is live today" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Questions, answered" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Get to class on time" })).toBeTruthy();
  });

  it("exposes the header anchor links", () => {
    const { container } = render(<LandingPage language="en" />);
    const header = container.querySelector("header");
    expect(header).toBeTruthy();
    for (const label of ["Features", "How it works", "For CRs and admins", "FAQ"]) {
      const link = within(header as HTMLElement).getByRole("link", { name: label });
      expect(link.getAttribute("href")).toMatch(/^#/);
    }
  });

  it("builds the FAQ as accessible disclosure buttons", async () => {
    render(<LandingPage language="en" />);
    const button = screen.getByRole("button", { name: /Does it work without internet/i });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(button);
    await waitFor(() => {
      expect(button.getAttribute("aria-expanded")).toBe("true");
    });
  });

  it("shows the honest availability statement, not a user count", () => {
    render(<LandingPage language="en" />);
    expect(screen.getByText(/Live today at Rajshahi Govt\. Polytechnic Institute/i)).toBeTruthy();
  });
});

describe("SEO", () => {
  it("emits JSON-LD with only verifiable facts and no price", () => {
    const jsonLd = landingJsonLd();
    expect(jsonLd["@type"]).toBe("SoftwareApplication");
    expect(jsonLd["applicationCategory"]).toBe("EducationalApplication");
    expect(jsonLd["name"]).toBe("Campus Path");
    expect(jsonLd["description"]).toBe(SITE_DESCRIPTION);
    // OQ-1 (is it free?) is unanswered, so no price may be published.
    expect(jsonLd).not.toHaveProperty("offers");
  });

  it("disallows the app routes and points at the sitemap in robots.txt", () => {
    const robots = readFileSync(resolve(ROOT, "public", "robots.txt"), "utf8");
    expect(robots).toMatch(/^User-agent: \*$/m);
    expect(robots).toMatch(/^Allow: \/$/m);
    expect(robots).toMatch(/^Disallow: \/cr$/m);
    expect(robots).toMatch(/^Disallow: \/shop$/m);
    expect(robots).toMatch(/^Sitemap: https:\/\/campus-path-chi\.vercel\.app\/sitemap\.xml$/m);
  });

  it("lists only the public pages in the sitemap", () => {
    const sitemap = readFileSync(resolve(ROOT, "public", "sitemap.xml"), "utf8");
    expect(sitemap).toContain("<loc>https://campus-path-chi.vercel.app/</loc>");
    // The legal pages are public and indexable, so they belong here too.
    expect(sitemap).toContain("<loc>https://campus-path-chi.vercel.app/privacy</loc>");
    expect(sitemap).toContain("<loc>https://campus-path-chi.vercel.app/terms</loc>");
    expect(sitemap.match(/<url>/g)).toHaveLength(3);
    // No app route may be listed: those need a session and are noindex.
    for (const route of ["/teachers", "/student", "/right-now", "/cr", "/shop", "/settings"]) {
      expect(sitemap).not.toContain(`campus-path-chi.vercel.app${route}<`);
    }
  });

  it("marks app routes noindex in the root route and the landing page indexable", () => {
    const root = readFileSync(resolve(ROOT, "src", "routes", "__root.tsx"), "utf8");
    expect(root).toMatch(/name: "robots", content: "noindex, nofollow"/);
    const index = readFileSync(resolve(ROOT, "src", "routes", "index.tsx"), "utf8");
    expect(index).toMatch(/name: "robots", content: "index, follow"/);
  });

  it("references a 1200x630 OG image", () => {
    const root = readFileSync(resolve(ROOT, "src", "routes", "__root.tsx"), "utf8");
    // The social image must be absolute: scrapers fetch it outside the page origin.
    expect(root).toContain("OG_IMAGE_URL");
    const seo = readFileSync(resolve(ROOT, "src", "lib", "seo.ts"), "utf8");
    expect(seo).toMatch(/OG_IMAGE_URL = `\$\{SITE_URL\}\/og-image\.png`/);
    expect(seo).toContain("OG_IMAGE_WIDTH = 1200");
    expect(seo).toContain("OG_IMAGE_HEIGHT = 630");
  });
});

describe("PWA standalone redirect", () => {
  it("redirects to /auth only when display-mode is standalone", async () => {
    const { useStandaloneRedirect } = await import("@/hooks/use-standalone-redirect");
    const replace = vi.fn();
    const original = window.location;

    // Not standalone — no redirect.
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        addEventListener() {},
        removeEventListener() {},
      }),
    });
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...original, replace, pathname: "/" },
    });

    const Probe = () => {
      useStandaloneRedirect("/auth");
      return null;
    };
    render(<Probe />);
    expect(replace).not.toHaveBeenCalled();

    // Standalone — redirects.
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: (query: string) => ({
        matches: true,
        media: query,
        addEventListener() {},
        removeEventListener() {},
      }),
    });
    render(<Probe />);
    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/auth");
    });
  });
});
