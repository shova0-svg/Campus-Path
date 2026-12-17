/**
 * The stageshow hero on the landing page.
 *
 * The hero is a miniature of the app, drawn by the stageshow kit, and it
 * runs a script: it measures the walk, then opens the route. These guard the
 * two things that can break without anyone noticing:
 *
 * - the phone renders at all in an environment with no ResizeObserver or
 *   IntersectionObserver (jsdom, an old browser);
 * - the wide design still carries its second object, the journey card, with
 *   the route drawn on it.
 *
 * jsdom has no layout, so the stage measures its box as zero wide and would
 * pick the narrow design. A host wrapper marked `data-ss-wide` is the kit's
 * own way of keeping the wide design regardless of the box.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { CampusPathHero } from "@/components/stageshow/CampusPathHero";

const wide = (
  <div data-ss-wide>
    <CampusPathHero />
  </div>
);

/** jsdom's matchMedia never matches, so the stage plays instead of resting. */
function reduceMotion() {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: query.includes("prefers-reduced-motion"),
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }) as unknown as MediaQueryList,
  );
}

afterEach(() => vi.restoreAllMocks());

describe("stageshow hero", () => {
  it("renders the phone with the next class on it", () => {
    const { container } = render(<CampusPathHero />);
    expect(container.querySelector(".cp-phone")).toBeTruthy();
    expect(container.textContent).toContain("Mathematics-I");
    expect(container.textContent).toContain("Room 2302");
  });

  it("carries the journey card and its map in the wide design", () => {
    const { container } = render(wide);
    const card = container.querySelector(".cp-card");
    expect(card).toBeTruthy();
    expect(card?.textContent).toContain("Next class journey");
    // The walk is drawn across the card's own map rather than named in a list.
    expect(card?.querySelector(".cp-map")).toBeTruthy();
    expect(card?.textContent).toContain("280 m");
  });

  it("shows a leave time that follows the walk", () => {
    const { container } = render(<CampusPathHero />);
    // A six-minute walk to a class that starts at 09:30, so the student
    // leaves at 09:24. The app's whole promise is that these two agree, so
    // the frame that shows one must not show the other.
    expect(container.textContent).toContain("Leave at 09:24");
    expect(container.textContent).not.toContain("09:25");
  });

  it("rests on the route, drawn, for a viewer who asked for less motion", () => {
    reduceMotion();
    const { container } = render(wide);
    // The poster is the finished state, not a frame caught mid-change: the
    // map is open with the walk across it.
    expect(container.querySelector(".cp-map")?.getAttribute("data-open")).toBe("true");
  });
});
