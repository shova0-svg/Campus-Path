import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

/**
 * The campus map panel.
 *
 * The map is a wide drawing, so it opens in a side panel. The split view that
 * puts the map beside the building list is chosen by viewport width, but the
 * panel is narrow even on a wide screen: side by side, the two columns shared
 * the panel's width and every building name was cut off. The panel therefore
 * asks for the stacked layout, and these tests pin that choice.
 */

import { CampusMapSplit } from "@/components/shell/CampusMapSplit";
import { INSTITUTES } from "@/lib/campus-data";

const institute = INSTITUTES.find((i) => i.id === "rpi") ?? INSTITUTES[0]!;

function renderSplit(stacked: boolean) {
  return render(
    <CampusMapSplit
      stacked={stacked}
      map={<div data-testid="map">map</div>}
      buildings={institute.buildings}
      locations={institute.locations}
    />,
  );
}

describe("the campus map split view", () => {
  it("puts the map above the building list when stacked", () => {
    const { container } = renderSplit(true);

    // The side-by-side view is hidden and the stacked one is shown.
    const sideBySide = container.querySelector('[class*="lg:grid-cols-"]');
    const stacked = container.querySelector('[class*="lg:block"]');

    expect(sideBySide?.className).toContain("lg:hidden");
    expect(stacked?.className).toContain("lg:block");
  });

  it("keeps the side-by-side view when it is not stacked", () => {
    const { container } = renderSplit(false);

    const sideBySide = container.querySelector('[class*="lg:grid-cols-"]');
    const stacked = container.querySelector('[class*="lg:block"]');

    expect(sideBySide?.className).not.toContain("lg:hidden");
    expect(stacked).toBeNull();
  });

  it("always shows the map", () => {
    renderSplit(true);
    // The map is rendered in both views; only one of them is visible.
    expect(screen.getAllByTestId("map").length).toBeGreaterThan(0);
  });
});
