import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { validateHomeSearch } from "@/lib/home-panels";
import { LandingPage } from "@/components/sohoj/LandingPage";
import { useAuth } from "@/hooks/use-auth";
import { usePreferences } from "@/hooks/use-preferences";
import { useStandaloneRedirect } from "@/hooks/use-standalone-redirect";
import { isStandalone } from "@/lib/pwa-standalone";
import { SITE_URL } from "@/lib/seo";

/**
 * The public entry route.
 *
 * `/` serves two audiences: the marketing landing page for a signed-out
 * visitor, and the signed-in home dashboard. The dashboard lives in its own
 * module and is loaded lazily, so a visitor who never signs in never
 * downloads the app's code and never triggers its data fetching
 * (DESIGN.md §15.1).
 */
const HomeRoute = lazy(() =>
  import("@/components/shell/HomeRoute").then((m) => ({ default: m.HomeRoute })),
);

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>) => validateHomeSearch(search),
  head: () => ({
    meta: [
      { title: "Campus Path — Find your way on campus" },
      {
        name: "description",
        content:
          "Your class routine, room navigation and campus notices in one app. Bangla and English, works offline, built for polytechnic students in Bangladesh.",
      },
      { property: "og:title", content: "Campus Path — Find your way on campus" },
      {
        property: "og:description",
        content:
          "Your class routine, room navigation and campus notices in one app. Bangla and English, works offline, built for polytechnic students in Bangladesh.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: SITE_URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Campus Path — Find your way on campus" },
      {
        name: "twitter:description",
        content:
          "Your class routine, room navigation and campus notices in one app. Bangla and English, works offline.",
      },
      // The root route defaults every route to noindex; the landing page is
      // the one page that should be indexed (DESIGN.md §12.5).
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: `${SITE_URL}/` }],
  }),
  component: Index,
});

/**
 * Shown while the app decides what to render.
 *
 * The landing page must never flash in an installed app: it is the marketing
 * page, and appearing for a moment before a redirect reads as a glitch. This
 * is a plain, quiet placeholder in the app's own colours, so the transition
 * to the sign-in screen is a change of screen rather than a flash of white.
 */
function AppSplash() {
  return (
    <div
      className="flex min-h-dvh items-center justify-center bg-[#0B1F3A]"
      role="status"
      aria-live="polite"
    >
      <span className="font-display text-sm tracking-tight text-white/70">Campus Path</span>
    </div>
  );
}

function Index() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const { language } = usePreferences();

  // `display-mode` is client-only, so the server cannot know whether this is
  // the installed app. The first paint is therefore the quiet splash, and the
  // landing page replaces it once the client knows it is a browser tab. This
  // keeps the installed app from ever flashing the marketing page.
  const [standalone, setStandalone] = useState(false);
  const [standaloneKnown, setStandaloneKnown] = useState(false);

  useEffect(() => {
    setStandalone(isStandalone());
    setStandaloneKnown(true);
  }, []);

  // The redirect is a client-side navigation, so it cannot race hydration.
  const redirect = useCallback(
    (target: string) => {
      void navigate({ to: target as "/auth", replace: true });
    },
    [navigate],
  );

  useStandaloneRedirect("/auth", redirect);

  if (standalone) return <AppSplash />;
  // Until the client knows it is a browser tab, show the splash rather than
  // the landing page — an installed app must never show it.
  if (!standaloneKnown) return <AppSplash />;
  // Until the auth state is known we render the landing page, so a
  // signed-out visitor never sees a flash of the dashboard.
  if (loading || !user) return <LandingPage language={language} />;

  return (
    <Suspense fallback={<AppSplash />}>
      <HomeRoute />
    </Suspense>
  );
}
