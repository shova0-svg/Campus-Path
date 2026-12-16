import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface Props {
  label: string;
  value: ReactNode;
  /** A short line under the value. */
  hint?: string;
  icon?: ReactNode;
  className?: string;
}

/**
 * A single number in the admin Overview (DESIGN.md §11.9).
 *
 * The Overview opens with four of these, so the admin sees the state of the
 * campus before any table.
 */
export function StatTile({ label, value, hint, icon, className }: Props) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)]",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        {icon ? <span className="shrink-0 text-primary">{icon}</span> : null}
      </div>
      <p className="font-display mt-1 text-2xl font-bold text-primary">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/** A row of stat tiles that wraps on a phone and makes four across on a desktop. */
export function StatTileGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("grid grid-cols-2 gap-3 lg:grid-cols-4", className)}>{children}</div>;
}
