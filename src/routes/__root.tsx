import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { PreferencesProvider } from "@/hooks/use-preferences";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ErrorState } from "@/components/sohoj/ErrorState";
import { openFeedback } from "@/lib/feedback";
import {
  landingJsonLd,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_URL,
  OG_IMAGE_WIDTH,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
} from "@/lib/seo";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { registerServiceWorker, reloadOnChunkError, reloadOnControllerChange } from "../lib/pwa";
import { hideLovableBadge } from "../lib/hide-badge";

// The app shell, the feedback dialog and the push-sound host are only used
// by signed-in routes. They are lazy so a signed-out visitor on the public
// landing page never downloads the authenticated application bundle.
const AppShellProvider = lazy(() =>
  import("@/components/shell/AppShellProvider").then((m) => ({
    default: m.AppShellProvider,
  })),
);
const FeedbackHost = lazy(() =>
  import("@/components/sohoj/FeedbackDialog").then((m) => ({ default: m.FeedbackHost })),
);
const PushSoundHost = lazy(() =>
  import("@/components/sohoj/PushSoundHost").then((m) => ({ default: m.PushSoundHost })),
);

function NotFoundComponent() {
  return (
    <ErrorState
      title="Page not found (404)"
      description="The page you're looking for doesn't exist or has been moved."
      onRetry={() => window.location.reload()}
      onHome={() => {
        window.location.href = "/";
      }}
      onReport={() =>
        openFeedback({ category: "idea", message: "Page not found link report", page: "404" })
      }
    />
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <ErrorState
      title="This page didn't load"
      description="Something went wrong while opening this page. Try again, go home, or send us a report."
      onRetry={() => {
        router.invalidate();
        reset();
      }}
      onHome={() => {
        window.location.href = "/";
      }}
      onReport={() =>
        openFeedback({
          category: "bug",
          message: `Auto error report: ${(error as Error).message.slice(0, 300)}`,
          page: "route-error",
        })
      }
    />
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Each content route, / included, must still set its own head().
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Campus Path — Find your way on campus" },
      {
        name: "description",
        content:
          "Find your way on campus — class routines, room navigation and QR checkpoints for polytechnic students in Bangladesh.",
      },
      { name: "author", content: "Campus Path" },
      { property: "og:title", content: SITE_NAME },
      {
        property: "og:description",
        content: SITE_DESCRIPTION,
      },
      { name: "theme-color", content: "#0B1F3A" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Campus Path" },
      { name: "application-name", content: "Campus Path" },
      { property: "og:site_name", content: SITE_NAME },
      { property: "og:type", content: "website" },
      { property: "og:url", content: SITE_URL },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: SITE_NAME },
      { name: "twitter:description", content: SITE_DESCRIPTION },
      { property: "og:image", content: OG_IMAGE_URL },
      { property: "og:image:width", content: String(OG_IMAGE_WIDTH) },
      { property: "og:image:height", content: String(OG_IMAGE_HEIGHT) },
      { property: "og:image:alt", content: "Campus Path — Find your way on campus" },
      { name: "twitter:image", content: OG_IMAGE_URL },
      // Signed-in routes are not for search engines. The landing page and the
      // auth screen override this with an indexable or noindex tag of their
      // own (DESIGN.md §12.5).
      { name: "robots", content: "noindex, nofollow" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify(landingJsonLd()),
      },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "icon", href: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { rel: "icon", href: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
      // Fonts are self-hosted so the app works offline and makes no third-party
      // request. Only the two critical body weights are preloaded. Dropping the
      // Bengali preload was measured and made the first paint slower, because
      // the Bangla headline then swapped in late.
      {
        rel: "preload",
        href: "/fonts/inter-latin.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        href: "/fonts/noto-bangla-bengali.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="bn">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    registerServiceWorker();
    reloadOnControllerChange();
    reloadOnChunkError();
    return hideLovableBadge();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <ErrorBoundary>
        <AuthProvider>
          <PreferencesProvider>
            <ShellRouter />
          </PreferencesProvider>
        </AuthProvider>
      </ErrorBoundary>
      {/* Toasts sit just above the bottom tab bar, never over the header. */}
      <Toaster
        position="bottom-center"
        richColors
        closeButton
        duration={5000}
        className="!bottom-[calc(5.5rem+env(safe-area-inset-bottom))]"
      />
    </QueryClientProvider>
  );
}

/**
 * Decides whether the current route renders inside the app shell.
 *
 * The landing page and the auth screens are public and render outside the
 * shell; everything signed-in runs inside it.
 *
 * `/` serves both audiences: the marketing landing page for signed-out
 * visitors and the home dashboard for signed-in ones. It is therefore a
 * public route only while nobody is signed in. Until the auth state is known
 * we keep it public, so a signed-out visitor never sees a flash of the shell.
 *
 * This lives inside <AuthProvider> because it reads the auth state.
 */
function ShellRouter() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { user, loading: authLoading } = useAuth();

  // The landing page and the auth screens are public and render outside the
  // app shell; everything signed-in runs inside it.
  //
  // `/` serves both audiences: the marketing landing page for signed-out
  // visitors and the home dashboard for signed-in ones. It is therefore a
  // public route only while nobody is signed in. Until the auth state is
  // known we keep it public, so a signed-out visitor never sees a flash of
  // the shell.
  const isPublicOnlyRoute = pathname === "/auth" || pathname === "/reset-password";
  const isLanding = pathname === "/";
  const isPublicRoute = isPublicOnlyRoute || (isLanding && (!user || authLoading));

  return isPublicRoute ? (
    <Outlet />
  ) : (
    <Suspense fallback={<Outlet />}>
      <AppShellProvider>
        <Outlet />
        {/* These hosts are app-only. Mounting them here keeps their code out
            of the public landing page bundle entirely. */}
        <FeedbackHost />
        <PushSoundHost />
      </AppShellProvider>
    </Suspense>
  );
}
