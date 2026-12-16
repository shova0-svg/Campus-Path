import { useMemo, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useShellViewport } from "@/hooks/use-shell-viewport";
import { cn } from "@/lib/utils";

export interface AdminColumn<T> {
  /** The column key, used for the sort state. */
  key: string;
  /** The header label. */
  label: string;
  /** The cell content for a row. */
  render: (row: T) => ReactNode;
  /** The value the column sorts by. Defaults to the rendered text. */
  sortValue?: (row: T) => string | number;
  /** The column width, as a CSS grid value. */
  width?: string;
  /** Hide the column on a phone. */
  hideOnPhone?: boolean;
  /** The column cannot be sorted. */
  unsortable?: boolean;
  /** Extra alignment for the header and the cells. */
  align?: "left" | "right";
}

interface Props<T> {
  columns: AdminColumn<T>[];
  rows: T[];
  /** A stable key for each row. */
  rowKey: (row: T) => string;
  /** The trailing action cell, rendered at the end of every row. */
  renderActions?: (row: T) => ReactNode;
  /** The message shown when there are no rows. */
  emptyMessage?: string;
  /** The accessible name of the table. */
  label?: string;
  className?: string;
}

/**
 * A dense, sortable admin table (DESIGN.md §11.9).
 *
 * The header stays put while the body scrolls, each column header sorts, and
 * the row's actions collapse into one trailing menu. On a phone the table
 * becomes a single-column dense list, because a four-column table does not fit
 * in 390px.
 */
export function AdminTable<T>({
  columns,
  rows,
  rowKey,
  renderActions,
  emptyMessage = "Nothing here yet.",
  label,
  className,
}: Props<T>) {
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [ascending, setAscending] = useState(true);
  const { mode, ready } = useShellViewport();

  const sorted = useMemo(() => {
    if (!sortKey) return rows;
    const column = columns.find((c) => c.key === sortKey);
    if (!column) return rows;
    const value = column.sortValue ?? ((row: T) => String(column.render(row)));
    return [...rows].sort((a, b) => {
      const av = value(a);
      const bv = value(b);
      if (typeof av === "number" && typeof bv === "number") {
        return ascending ? av - bv : bv - av;
      }
      const cmp = String(av).localeCompare(String(bv), undefined, { numeric: true });
      return ascending ? cmp : -cmp;
    });
  }, [rows, columns, sortKey, ascending]);

  function toggleSort(key: string) {
    if (sortKey === key) {
      setAscending((v) => !v);
      return;
    }
    setSortKey(key);
    setAscending(true);
  }

  // The phone list: one card per row instead of a table. The first render
  // always uses the table so the server markup and the first client render
  // match; the phone list appears after the viewport is known.
  if (ready && mode !== "laptop") {
    return (
      <PhoneList
        columns={columns}
        rows={sorted}
        rowKey={rowKey}
        renderActions={renderActions}
        emptyMessage={emptyMessage}
        label={label}
        className={className}
      />
    );
  }

  return (
    <div className={cn("overflow-hidden rounded-2xl border border-border bg-card", className)}>
      <div className="max-h-[calc(100dvh-19rem)] overflow-auto">
        <Table aria-label={label}>
          <TableHeader className="sticky top-0 z-10 bg-muted/95 backdrop-blur">
            <TableRow className="hover:bg-transparent">
              {columns.map((column) => {
                const active = sortKey === column.key;
                const Icon = active ? (ascending ? ArrowUp : ArrowDown) : ChevronsUpDown;
                return (
                  <TableHead
                    key={column.key}
                    className={cn(
                      "h-10 whitespace-nowrap px-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground",
                      column.align === "right" && "text-right",
                    )}
                    style={column.width ? { width: column.width } : undefined}
                    aria-sort={
                      active
                        ? ascending
                          ? "ascending"
                          : "descending"
                        : column.unsortable
                          ? "none"
                          : undefined
                    }
                  >
                    {column.unsortable ? (
                      column.label
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggleSort(column.key)}
                        className="inline-flex items-center gap-1 rounded transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {column.label}
                        <Icon className="size-3 shrink-0" />
                      </button>
                    )}
                  </TableHead>
                );
              })}
              {renderActions ? <TableHead className="w-12 px-3" /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={columns.length + (renderActions ? 1 : 0)}
                  className="py-10 text-center text-xs text-muted-foreground"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : (
              sorted.map((row) => (
                <TableRow key={rowKey(row)}>
                  {columns.map((column) => (
                    <TableCell
                      key={column.key}
                      className={cn("px-3 py-2 text-xs", column.align === "right" && "text-right")}
                    >
                      {column.render(row)}
                    </TableCell>
                  ))}
                  {renderActions ? (
                    <TableCell className="px-2 py-1.5 text-right">{renderActions(row)}</TableCell>
                  ) : null}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

/** The phone version: one dense card per row instead of a table. */
function PhoneList<T>({
  columns,
  rows,
  rowKey,
  renderActions,
  emptyMessage,
  label,
  className,
}: {
  columns: AdminColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  renderActions?: ((row: T) => ReactNode) | undefined;
  emptyMessage?: string | undefined;
  label?: string | undefined;
  className?: string | undefined;
}) {
  return (
    <ul aria-label={label} className={cn("space-y-2", className)}>
      {rows.length === 0 ? (
        <li className="rounded-2xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
          {emptyMessage}
        </li>
      ) : (
        rows.map((row) => (
          <li
            key={rowKey(row)}
            className="rounded-2xl border border-border bg-card p-3 shadow-[var(--shadow-card)]"
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1 space-y-1">
                {columns.map((column, i) => (
                  <div key={column.key} className="flex items-baseline gap-2">
                    <span className="w-20 shrink-0 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {column.label}
                    </span>
                    <span className={cn("min-w-0 flex-1 text-xs", i === 0 && "font-semibold")}>
                      {column.render(row)}
                    </span>
                  </div>
                ))}
              </div>
              {renderActions ? <div className="shrink-0">{renderActions(row)}</div> : null}
            </div>
          </li>
        ))
      )}
    </ul>
  );
}
