/**
 * PWA launch and first-run account setup.
 *
 * These cover two failures reported from the installed app:
 *
 *  1. The installed app showed a blank, flickering landing page with nothing
 *     in the console. The standalone redirect used a full-page navigation
 *     that raced hydration, and the service worker registration swallowed its
 *     errors.
 *
 *  2. A new Google user was signed straight into an account with default
 *     class details instead of being asked for their own.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { useStandaloneRedirect } from "@/hooks/use-standalone-redirect";
import { isStandalone } from "@/lib/pwa-standalone";

const ROOT = resolve(__dirname, "..", "..");

/** Makes `(display-mode: standalone)` match, as it does in an installed app. */
function mockStandalone(matches: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query.includes("display-mode: standalone") ? matches : false,
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }),
  });
}

describe("installed-app detection", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reports standalone only when display-mode matches", () => {
    mockStandalone(true);
    expect(isStandalone()).toBe(true);
    mockStandalone(false);
    expect(isStandalone()).toBe(false);
  });

  it("treats a browser without matchMedia as not standalone", () => {
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    expect(isStandalone()).toBe(false);
  });
});

describe("standalone redirect", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses the given navigation callback instead of a full page load", async () => {
    mockStandalone(true);
    const onRedirect = vi.fn();
    const replace = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...original, replace, pathname: "/" },
    });

    const Probe = () => {
      useStandaloneRedirect("/auth", onRedirect);
      return null;
    };
    render(<Probe />);

    await waitFor(() => expect(onRedirect).toHaveBeenCalledWith("/auth"));
    // The full-page navigation is the thing that raced hydration and left
    // the installed app on a blank page, so it must not be used.
    expect(replace).not.toHaveBeenCalled();
  });

  it("does not redirect when the app is running in a browser tab", () => {
    mockStandalone(false);
    const onRedirect = vi.fn();
    const Probe = () => {
      useStandaloneRedirect("/auth", onRedirect);
      return null;
    };
    render(<Probe />);
    expect(onRedirect).not.toHaveBeenCalled();
  });

  it("does not redirect a signed-in user to the sign-in screen", () => {
    mockStandalone(true);
    const onRedirect = vi.fn();
    const replace = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...original, replace, pathname: "/" },
    });

    const Probe = () => {
      useStandaloneRedirect("/auth", onRedirect, { signedIn: true });
      return null;
    };
    render(<Probe />);

    // A signed-in user is already in the app. Sending them to /auth would
    // sign them out of the installed app they just opened.
    expect(onRedirect).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("installed app does not flash the landing page", () => {
  const indexSource = readFileSync(resolve(ROOT, "src", "routes", "index.tsx"), "utf8");

  it("renders a splash rather than the landing page before the mode is known", () => {
    // The first paint must not be the marketing page: in an installed app
    // that is the flash the user reported.
    expect(indexSource).toContain("standaloneKnown");
    expect(indexSource).toMatch(/if \(!standaloneKnown\) return <AppSplash \/>/);
  });

  it("never renders the landing page while standalone", () => {
    // The splash is for a signed-out installed app only. A signed-in user
    // must reach the dashboard: painting the splash unconditionally left
    // the installed app on a blank "Campus Path" screen after signing in.
    expect(indexSource).toMatch(/if \(standalone && !user\) return <AppSplash \/>/);
    expect(indexSource).not.toMatch(/if \(standalone\) return <AppSplash \/>/);
  });

  it("redirects with the router, not a hard navigation", () => {
    expect(indexSource).toContain('useStandaloneRedirect("/auth", redirect');
    expect(indexSource).toContain('navigate({ to: target as "/auth", replace: true })');
  });

  it("does not redirect a signed-in user to the sign-in screen", () => {
    // Sending a signed-in user to /auth signs them out of the app they
    // just opened.
    expect(indexSource).toContain("signedIn: Boolean(user)");
  });
});

describe("service worker failures are reported", () => {
  const pwaSource = readFileSync(resolve(ROOT, "src", "lib", "pwa.ts"), "utf8");

  it("logs a registration failure instead of swallowing it", () => {
    expect(pwaSource).toContain("logError");
    expect(pwaSource).not.toMatch(/\.catch\(\(\) => \{\s*\/\/ Offline support is best-effort/);
  });

  it("does not reload on the very first service worker activation", () => {
    // A reload on first activation blanks the installed app's screen and
    // re-runs the whole boot for no benefit.
    expect(pwaSource).toContain("hadController");
    expect(pwaSource).toMatch(/if \(!hadController\) \{\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*return;/);
  });
});

describe("the service worker cache write is awaited", () => {
  const swSource = readFileSync(resolve(ROOT, "public", "sw.js"), "utf8");

  it("keeps the worker alive for the cache write", () => {
    // A fire-and-forget `caches.open().then(c.put())` is cut short when the
    // browser tears the worker down, which silently loses the entry. The
    // assets then never become available offline, and the installed app opens
    // on a blank screen with no network to fall back on.
    expect(swSource).toContain("event.waitUntil(cacheWrite(res))");
    expect(swSource).not.toMatch(/void caches\.open\(CACHE\)\.then\(\(c\) => c\.put\(/);
  });

  it("caches the assets the app loads", () => {
    // The static-asset branch has to cache what it fetches, or the offline
    // shell has no JavaScript to boot with.
    expect(swSource).toMatch(/caches\.match\(request\)\.then\(/);
    expect(swSource).toContain("cache.put(request, copy)");
  });

  it("keeps the cached shell as the offline fallback", () => {
    // The app is a single-page app, so any cached shell boots the router.
    expect(swSource).toContain('caches.match("/")');
  });
});

describe("standalone mode is watched, not read once", () => {
  const standaloneSource = readFileSync(resolve(ROOT, "src", "lib", "pwa-standalone.ts"), "utf8");

  it("installs the media-query listener when someone subscribes", () => {
    // Without this the subscription only ever reports the value at subscribe
    // time, and the app window opening or closing is never noticed.
    const subscribe = standaloneSource.slice(
      standaloneSource.indexOf("export function subscribeStandalone"),
      standaloneSource.indexOf("export function subscribeStandalone") + 600,
    );
    expect(subscribe).toContain("ensureMediaQuery()");
  });
});

describe("first-run account setup", () => {
  const setupSource = readFileSync(resolve(ROOT, "src", "routes", "setup.tsx"), "utf8");
  const authSource = readFileSync(resolve(ROOT, "src", "lib", "supabase-auth.ts"), "utf8");

  it("sends a Google sign-in to the setup screen", () => {
    // The old flow sent the user to /student, which opened the account page
    // with a half-made profile.
    expect(authSource).toContain('GOOGLE_REDIRECT_PATH = "/setup"');
    expect(authSource).toContain("redirectTo: `${window.location.origin}${GOOGLE_REDIRECT_PATH}`");
  });

  it("asks for the class details before the account is finished", () => {
    for (const field of ["setup-name", "setup-institute", "setup-department"]) {
      expect(setupSource).toContain(`id="${field}"`);
    }
    expect(setupSource).toContain('id="setup-semester"');
    expect(setupSource).toContain('id="setup-shift"');
  });

  it("keeps saving disabled until a department is chosen", () => {
    // Without a department the account would be the same default account
    // the user complained about.
    expect(setupSource).toContain("const ready = Boolean(instituteId && department)");
    expect(setupSource).toContain("disabled={saving || !ready}");
  });

  it("saves the profile only after the user submits the form", () => {
    // No auto-save on load.
    expect(setupSource).not.toMatch(/saveStudentProfile\([^)]*\);[\s\S]{0,80}\}, \[/);
  });

  it("sends a signed-in user without a profile to the setup screen", () => {
    const homeRoute = readFileSync(
      resolve(ROOT, "src", "components", "shell", "HomeRoute.tsx"),
      "utf8",
    );
    expect(homeRoute).toContain('navigate({ to: "/setup", replace: true })');
  });

  it("reads the class profile from the server when the local cache is empty", () => {
    // A returning user on a new phone has no local cache, but the class
    // profile is still on the server. Reading it there keeps the user out of
    // the setup screen.
    const homeRoute = readFileSync(
      resolve(ROOT, "src", "components", "shell", "HomeRoute.tsx"),
      "utf8",
    );
    expect(homeRoute).toContain("loadStudentProfile(user.id)");
    expect(homeRoute).toContain("safeSet(STUDENT_KEY, JSON.stringify(merged))");
  });

  it("lets a returning user past the setup screen", () => {
    // `student_profiles` has no name column, so the class row can only say
    // which class the student is in. Reading the name from it meant the gate
    // could never pass and every returning user was sent back to setup.
    expect(setupSource).toContain("if (remote && remote.department)");
    expect(setupSource).not.toContain("remote.name");
  });

  it("waits for the display name before deciding", () => {
    // The name is read from `profiles` after the session is applied, so it
    // arrives a moment after the user. The gate has to wait for it, or a
    // returning user is sent back to setup on a race.
    expect(setupSource).toContain("if (!displayName) return;");
    expect(setupSource).toContain("checkedUser.current === user.id");
  });
});
