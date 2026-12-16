import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

/**
 * The phone layout of the Home detail sheets.
 *
 * The sheet is a bottom sheet on a phone, and the places sheet carries the
 * widest content: a start-point select beside a Scan QR button, a row of
 * filter chips and a search field. A grid track sizes itself to its content's
 * min-content width by default, so that content pushed the track past the
 * screen and the right-hand end — the Scan QR button, the last filter chip —
 * was cut off. These tests pin the track back inside the screen.
 */

import { ResponsiveSheet } from "@/components/shell/ResponsiveSheet";

/** The phone breakpoint: the sheet is a bottom sheet below `sm`. */
function setPhoneViewport() {
  Object.defineProperty(window, "innerWidth", { value: 390, configurable: true, writable: true });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

describe("the phone bottom sheet", () => {
  it("keeps its content inside the screen", () => {
    setPhoneViewport();
    render(
      <ResponsiveSheet open onOpenChange={() => {}} title="জায়গা খুঁজুন / Places">
        <div data-testid="body">body</div>
      </ResponsiveSheet>,
    );

    const dialog = screen.getByRole("dialog");
    const cls = dialog.className;

    // A single `minmax(0, 1fr)` track: the zero minimum lets the track shrink
    // below its content's min-content width, so a wide child scrolls inside
    // the sheet instead of pushing the sheet off the screen.
    expect(cls).toContain("grid-cols-[minmax(0,1fr)]");
    expect(cls).toContain("max-w-none");
  });

  it("lets the content shrink instead of overflowing", () => {
    setPhoneViewport();
    render(
      <ResponsiveSheet open onOpenChange={() => {}} title="Places">
        <div data-testid="body">body</div>
      </ResponsiveSheet>,
    );

    const body = screen.getByTestId("body");
    // `min-w-0` on the wrapper: without it the grid item's automatic minimum
    // size is its content's min-content width.
    expect(body.parentElement?.className).toContain("min-w-0");
  });

  it("puts the close button clear of the title", () => {
    setPhoneViewport();
    render(
      <ResponsiveSheet open onOpenChange={() => {}} title="Places">
        <div>body</div>
      </ResponsiveSheet>,
    );

    const title = screen.getByText("Places");
    // The close button sits in the sheet's top-right corner, so the title
    // keeps room for it instead of running underneath.
    expect(title.className).toContain("pr-8");
  });
});
