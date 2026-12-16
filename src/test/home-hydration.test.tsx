import { describe, expect, it, vi } from "vitest";
import { renderToString } from "react-dom/server";
import { hydrateRoot } from "react-dom/client";
import { act } from "react";
import { HomeAlertStrip } from "@/components/shell/HomeAlertStrip";
import { HomeStatusCard } from "@/components/shell/HomeStatusCard";
import { HomeTiles } from "@/components/shell/HomeTiles";

/**
 * The Home screen must not cause a hydration mismatch.
 *
 * The app is server-rendered, and Home carries time-dependent text — the
 * greeting, the countdown, the class count. Those are computed after mount,
 * so the server markup and the first client render must be identical. React
 * reports a mismatch as error #418; this test fails if it sees one.
 */

vi.mock("@tanstack/react-router", async (orig) => {
  const actual = await orig<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ children, to, ...props }: { children?: unknown; to?: string }) => (
      <a href={to ?? "#"} {...props}>
        {children as never}
      </a>
    ),
  };
});

const PROFILE = {
  email: "student@example.test",
  name: "Student",
  instituteId: "rpi",
  department: "cst",
  semester: 4,
  group: "A",
  shift: "1",
};

/** Wednesday, Dhaka 08:15 — the class is running. */
const NOW = new Date("2026-12-16T02:15:00Z");

describe("Home hydration", () => {
  it("renders the same markup on the server and on the client", async () => {
    const errors: unknown[][] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => {
      errors.push(args);
    };
    // React needs this flag before act() may be used.
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

    const tree = (
      <div>
        <HomeAlertStrip banner={null} />
        <HomeStatusCard
          profile={PROFILE as never}
          leaveAt="07:53"
          walkMinutes={7}
          onOpenJourney={() => {}}
          now={NOW}
        />
        <HomeTiles
          routineCount={5}
          unreadCount={2}
          liveCount={3}
          noticeCount={1}
          onOpenPanel={() => {}}
          onScan={() => {}}
        />
      </div>
    );

    const serverHtml = renderToString(tree);

    const container = document.createElement("div");
    container.innerHTML = serverHtml;
    document.body.appendChild(container);

    await act(async () => {
      hydrateRoot(container, tree);
    });

    console.error = originalError;

    // React logs a hydration mismatch through console.error, mentioning the
    // error code 418 or "did not match".
    const mismatches = errors.filter((args) =>
      args.some(
        (a) =>
          typeof a === "string" &&
          (a.includes("418") || a.includes("did not match") || a.includes("Hydration")),
      ),
    );

    expect(mismatches).toEqual([]);
    // Only real errors matter; React's own act() warning is not one of them.
    expect(errors.filter((args) => !String(args[0]).includes("act(...)"))).toEqual([]);

    container.remove();
  });
});
