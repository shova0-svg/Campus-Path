import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AdminTable, type AdminColumn } from "@/components/shell/AdminTable";
import { RowActionMenu } from "@/components/shell/RowActionMenu";
import { StatTile, StatTileGrid } from "@/components/shell/StatTile";
import { AccountNav } from "@/components/sohoj/AccountNav";
import { EMPTY_SHOP_FILTERS, type ShopFilters } from "@/components/sohoj/shop/shop-filters";
import { ShopFilterPanel } from "@/components/sohoj/shop/ShopFilterPanel";

/**
 * Phase D: the admin table, the shop filters, the account navigation and the
 * stat tiles.
 *
 * These are the new building blocks the Phase D screens are made of, so the
 * tests check the behaviour the screens depend on: sorting, the trailing
 * action menu, the filter fields and the navigation list.
 */

// The account nav reads the current path from the router.
vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    ...props
  }: {
    children: React.ReactNode;
    to: string;
    "aria-current"?: "page" | undefined;
  }) => (
    <a href={to} aria-current={props["aria-current"]}>
      {children}
    </a>
  ),
  useRouterState: () => "/settings/profile",
}));

interface Row {
  name: string;
  room: string;
  floor: number;
}

const ROWS: Row[] = [
  { name: "Zebra Hall", room: "1308", floor: 1 },
  { name: "Alpha Hall", room: "2302", floor: 2 },
  { name: "Mitra Hall", room: "2106", floor: 2 },
];

const COLUMNS: AdminColumn<Row>[] = [
  {
    key: "name",
    label: "Room",
    sortValue: (r) => r.name,
    render: (r) => r.name,
  },
  {
    key: "room",
    label: "Number",
    sortValue: (r) => r.room,
    render: (r) => r.room,
  },
  {
    key: "floor",
    label: "Floor",
    sortValue: (r) => r.floor,
    render: (r) => r.floor,
  },
];

describe("Admin table", () => {
  it("renders a header cell for every column", () => {
    render(<AdminTable columns={COLUMNS} rows={ROWS} rowKey={(r) => r.name} label="Rooms" />);
    const table = screen.getByRole("table", { name: "Rooms" });
    expect(within(table).getByText("Room")).toBeTruthy();
    expect(within(table).getByText("Number")).toBeTruthy();
    expect(within(table).getByText("Floor")).toBeTruthy();
  });

  it("sorts by a column when its header is pressed", async () => {
    const { container } = render(
      <AdminTable columns={COLUMNS} rows={ROWS} rowKey={(r) => r.name} label="Rooms" />,
    );
    const header = screen.getByRole("button", { name: /Room/ });
    fireEvent.click(header);

    const names = [...container.querySelectorAll("tbody tr")].map(
      (tr) => tr.querySelector("td")?.textContent ?? "",
    );
    expect(names).toEqual(["Alpha Hall", "Mitra Hall", "Zebra Hall"]);
  });

  it("reverses the order when the same column is pressed again", async () => {
    const { container } = render(
      <AdminTable columns={COLUMNS} rows={ROWS} rowKey={(r) => r.name} label="Rooms" />,
    );
    const header = screen.getByRole("button", { name: /Room/ });
    fireEvent.click(header);
    fireEvent.click(header);

    const names = [...container.querySelectorAll("tbody tr")].map(
      (tr) => tr.querySelector("td")?.textContent ?? "",
    );
    expect(names).toEqual(["Zebra Hall", "Mitra Hall", "Alpha Hall"]);
  });

  it("marks the sorted column for assistive technology", () => {
    render(<AdminTable columns={COLUMNS} rows={ROWS} rowKey={(r) => r.name} label="Rooms" />);
    const header = screen.getByRole("button", { name: /Room/ });
    fireEvent.click(header);
    const cell = header.closest("th");
    expect(cell?.getAttribute("aria-sort")).toBe("ascending");
  });

  it("shows the empty message when there are no rows", () => {
    render(
      <AdminTable
        columns={COLUMNS}
        rows={[]}
        rowKey={(r) => r.name}
        emptyMessage="No rooms here yet."
        label="Rooms"
      />,
    );
    expect(screen.getByText("No rooms here yet.")).toBeTruthy();
  });

  it("gives every row a trailing action menu", () => {
    render(
      <AdminTable
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(r) => r.name}
        label="Rooms"
        renderActions={(r) => (
          <RowActionMenu
            label={`Actions for ${r.name}`}
            actions={[{ label: "Edit", onSelect: () => {} }]}
          />
        )}
      />,
    );
    expect(screen.getByLabelText("Actions for Zebra Hall")).toBeTruthy();
    expect(screen.getByLabelText("Actions for Alpha Hall")).toBeTruthy();
  });
});

describe("Trailing row action menu", () => {
  it("keeps a 44px touch target on the trigger", () => {
    render(
      <RowActionMenu label="Actions for Room" actions={[{ label: "Edit", onSelect: () => {} }]} />,
    );
    const trigger = screen.getByLabelText("Actions for Room");
    expect(trigger.className).toContain("size-9");
  });

  it("does not render when there are no actions", () => {
    const { container } = render(<RowActionMenu label="Actions for Room" actions={[]} />);
    expect(container.querySelector("button")).toBeNull();
  });
});

describe("Shop filter panel", () => {
  it("renders the filter fields the browse page needs", () => {
    render(<ShopFilterPanel filters={EMPTY_SHOP_FILTERS} onChange={() => {}} resultCount={12} />);
    expect(screen.getByLabelText(/Category/)).toBeTruthy();
    expect(screen.getByLabelText(/Condition/)).toBeTruthy();
    expect(screen.getByLabelText(/Department/)).toBeTruthy();
    expect(screen.getByLabelText("Minimum price")).toBeTruthy();
    expect(screen.getByLabelText("Maximum price")).toBeTruthy();
    expect(screen.getByLabelText(/Sort/)).toBeTruthy();
    expect(screen.getByText(/12 items/)).toBeTruthy();
  });

  it("shows the reset button only when a filter is active", () => {
    const { rerender } = render(
      <ShopFilterPanel filters={EMPTY_SHOP_FILTERS} onChange={() => {}} />,
    );
    expect(screen.queryByRole("button", { name: /Reset/ })).toBeNull();

    const active: ShopFilters = { ...EMPTY_SHOP_FILTERS, category: "books_notes" };
    rerender(<ShopFilterPanel filters={active} onChange={() => {}} />);
    expect(screen.getByRole("button", { name: /Reset/ })).toBeTruthy();
  });
});

describe("Account navigation", () => {
  it("lists every settings row", () => {
    render(<AccountNav />);
    expect(screen.getByText("Edit profile")).toBeTruthy();
    expect(screen.getByText("Class info")).toBeTruthy();
    expect(screen.getByText("Notifications")).toBeTruthy();
    expect(screen.getByText("Appearance")).toBeTruthy();
    expect(screen.getByText("About")).toBeTruthy();
  });

  it("marks the current row", () => {
    render(<AccountNav />);
    const current = screen.getByText("Edit profile").closest("a");
    expect(current?.getAttribute("aria-current")).toBe("page");
  });
});

describe("Admin stat tiles", () => {
  it("shows the label, the value and the hint", () => {
    render(<StatTile label="Rooms" value={42} hint="12 shown" />);
    expect(screen.getByText("Rooms")).toBeTruthy();
    expect(screen.getByText("42")).toBeTruthy();
    expect(screen.getByText("12 shown")).toBeTruthy();
  });

  it("lays the tiles out four across on a wide screen", () => {
    const { container } = render(
      <StatTileGrid>
        <StatTile label="A" value={1} />
        <StatTile label="B" value={2} />
      </StatTileGrid>,
    );
    expect(container.querySelector(".lg\\:grid-cols-4")).toBeTruthy();
  });
});
