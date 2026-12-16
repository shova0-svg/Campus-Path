import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OPEN_AI_EVENT } from "@/lib/shell-events";

vi.mock("@tanstack/react-router", async (orig) => {
  const actual = await orig<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    // `Button asChild` merges its props onto the link, so aria-label has to survive the
    // mock for the account control to keep its accessible name.
    Link: ({
      children,
      to,
      ...rest
    }: {
      children?: unknown;
      to?: string;
      "aria-label"?: string;
    }) => (
      <a href={to ?? "#"} aria-label={rest["aria-label"]}>
        {children as never}
      </a>
    ),
  };
});

vi.mock("@/hooks/use-preferences", () => ({
  usePreferences: () => ({
    language: "en",
    t: (key: string) => key,
    toggleLanguage: vi.fn(),
  }),
}));

vi.mock("@/hooks/use-install-prompt", () => ({
  useInstallPrompt: () => ({ canPrompt: false, install: vi.fn() }),
}));

const { AppTopBar } = await import("@/components/shell/AppTopBar");

describe("AppTopBar AI trigger", () => {
  // The phone reaches the AI from the bottom tab bar. This bar only renders on tablet
  // and wider, so it is the desktop trigger — without it a desktop user has no way in.
  it("opens the AI drawer from the top bar", () => {
    const onOpen = vi.fn();
    window.addEventListener(OPEN_AI_EVENT, onOpen);
    render(<AppTopBar />);

    fireEvent.click(screen.getByRole("button", { name: "askAi" }));

    expect(onOpen).toHaveBeenCalledTimes(1);
    window.removeEventListener(OPEN_AI_EVENT, onOpen);
  });

  // The button sits with the language and account controls rather than floating over
  // the page, so the three read as one cluster.
  it("sits alongside the language and account controls", () => {
    render(<AppTopBar />);
    expect(screen.getByRole("button", { name: "askAi" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /language/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "navAccount" })).toBeInTheDocument();
  });
});
