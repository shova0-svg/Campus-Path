import { lazy, Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { validateHomeSearch } from "@/lib/home-panels";
import { LandingPage } from "@/components/sohoj/LandingPage";
import { useAuth } from "@/hooks/use-auth";
import { usePreferences } from "@/hooks/use-preferences";
import { useStandaloneRedirect } from "@/hooks/use-standalone-redirect";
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

function Index() {
  const { user, loading } = useAuth();
  const { language } = usePreferences();
  // An installed PWA opens straight to the sign-in screen (DESIGN.md §12.5).
  useStandaloneRedirect("/auth");

  // Until the auth state is known we render the landing page, so a
  // signed-out visitor never sees a flash of the dashboard.
  if (loading || !user) return <LandingPage language={language} />;

  return (
    <Suspense fallback={<LandingPage language={language} />}>
      <HomeRoute />
    </Suspense>
  );
}
