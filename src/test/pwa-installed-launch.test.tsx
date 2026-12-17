/**
 * The installed app must open on a usable screen.
 *
 * The bug this covers: after installing the PWA and signing in, the app
 * showed a blank page with only the words "Campus Path" on it.
 *
 * The cause was in the public entry route (`src/routes/index.tsx`). It
 * rendered the app splash whenever the app was running standalone:
 *
 *     if (standalone) return <AppSplash />;
 *
 * That check ran before the auth state was consulted, so a signed-in
 * installed app could never reach the dashboard — the splash was all it
 * would ever paint. The splash is the navy screen with the single line
 * "Campus Path", which is exactly what the user reported.
 *
 * These tests render the route's real component with a signed-in auth
 * provider and assert that the dashboard is what appears.
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";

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

const navigateMock = vi.fn();

vi.mock("@tanstack/react-router", async (orig) => {
  const actual = await orig<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    useNavigate: () => navigateMock,
    Link: ({ children, to, ...props }: { children?: unknown; to?: string }) => (
      <a href={to ?? "#"} {...props}>
        {children as never}
      </a>
    ),
  };
});

const authState: { user: unknown; loading: boolean } = { user: null, loading: false };

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => authState,
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@/hooks/use-preferences", () => ({
  usePreferences: () => ({ language: "en", setLanguage: vi.fn(), t: (k: string) => k }),
}));

// The dashboard is a large, lazy module. It is replaced with a marker so the
// test asserts on the routing decision, not on the dashboard's own internals.
vi.mock("@/components/shell/HomeRoute", () => ({
  HomeRoute: () => <div data-testid="home-dashboard">Home dashboard</div>,
}));

vi.mock("@/components/sohoj/LandingPage", () => ({
  LandingPage: () => <div data-testid="landing-page">Find your way on campus</div>,
}));

import { Route as IndexRoute } from "@/routes/index";

// The route module exposes its component through the route object.
const Index = IndexRoute.options.component as React.ComponentType;

function renderIndex() {
  return render(<Index />);
}

describe("the installed app after signing in", () => {
  afterEach(() => {
    vi.clearAllMocks();
    authState.user = null;
    authState.loading = false;
  });

  it("shows the dashboard, not the splash, when the user is signed in", async () => {
    // The installed app.
    mockStandalone(true);
    authState.user = { id: "u1", email: "student@example.test" };
    authState.loading = false;

    renderIndex();

    await waitFor(() => {
      expect(screen.getByTestId("home-dashboard")).toBeInTheDocument();
    });

    // The splash is the blank "Campus Path" screen. It must not still be there.
    expect(screen.queryByText("Campus Path")).not.toBeInTheDocument();
  });

  it("does not redirect a signed-in user away from the app", async () => {
    mockStandalone(true);
    authState.user = { id: "u1", email: "student@example.test" };
    authState.loading = false;

    renderIndex();

    await waitFor(() => {
      expect(screen.getByTestId("home-dashboard")).toBeInTheDocument();
    });

    // A signed-in visitor must stay put. Redirecting them to the sign-in
    // screen would sign them out of the app they just opened.
    expect(navigateMock).not.toHaveBeenCalledWith(expect.objectContaining({ to: "/auth" }));
  });

  it("sends a signed-out installed app to the sign-in screen", async () => {
    mockStandalone(true);
    authState.user = null;
    authState.loading = false;

    renderIndex();

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith(expect.objectContaining({ to: "/auth" }));
    });

    // It must not fall back to the marketing page either.
    expect(screen.queryByTestId("landing-page")).not.toBeInTheDocument();
  });

  it("shows the landing page in a browser tab", async () => {
    mockStandalone(false);
    authState.user = null;
    authState.loading = false;

    renderIndex();

    await waitFor(() => {
      expect(screen.getByTestId("landing-page")).toBeInTheDocument();
    });
  });

  it("does not redirect while the session is still being read", async () => {
    // While the session loads, every visitor looks signed out. Redirecting
    // now would bounce a signed-in user to the sign-in screen.
    mockStandalone(true);
    authState.user = null;
    authState.loading = true;

    renderIndex();

    await waitFor(() => {
      expect(screen.getByText("Campus Path")).toBeInTheDocument();
    });

    expect(navigateMock).not.toHaveBeenCalledWith(expect.objectContaining({ to: "/auth" }));
  });

  it("server-renders the splash, so the installed app never flashes the landing page", () => {
    // `display-mode` cannot be read on the server, so the server sends the
    // splash. The client then decides. This keeps the first paint free of the
    // marketing page.
    mockStandalone(true);
    const html = renderToString(<Index />);
    expect(html).toContain("Campus Path");
    expect(html).not.toContain("Find your way on campus");
  });
});
