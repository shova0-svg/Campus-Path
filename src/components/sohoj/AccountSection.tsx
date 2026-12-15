import { type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** A titled group of rows inside the Account Center. */
export function AccountSection({
  title,
  children,
  className,
}: {
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-2", className)}>
      {title ? (
        <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {title}
        </h2>
      ) : null}
      <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-[var(--shadow-card)]">
        {children}
      </div>
    </section>
  );
}

/** A tappable row that navigates somewhere. */
export function AccountRow({
  icon,
  label,
  hint,
  value,
  to,
  onClick,
  destructive,
  trailing,
}: {
  icon?: ReactNode;
  label: ReactNode;
  hint?: ReactNode;
  value?: ReactNode;
  to?: string;
  onClick?: () => void;
  destructive?: boolean;
  trailing?: ReactNode;
}) {
  const inner = (
    <>
      {icon ? (
        <span
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-xl",
            destructive ? "bg-landmark-soft text-destructive" : "bg-primary-soft text-primary",
          )}
        >
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 text-left">
        <span
          className={cn(
            "block truncate text-sm font-medium",
            destructive ? "text-destructive" : "text-foreground",
          )}
        >
          {label}
        </span>
        {hint ? (
          <span className="block truncate text-[11px] text-muted-foreground">{hint}</span>
        ) : null}
      </span>
      {value ? (
        <span className="max-w-[40%] truncate text-xs text-muted-foreground">{value}</span>
      ) : null}
      {trailing ??
        (to || onClick ? <ChevronRight className="size-4 shrink-0 text-muted-foreground" /> : null)}
    </>
  );

  const classes =
    "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  if (to) {
    return (
      <a href={to} className={classes}>
        {inner}
      </a>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes}>
        {inner}
      </button>
    );
  }
  return <div className={classes}>{inner}</div>;
}

/** A labelled value inside a row, used for read-only account facts. */
export function AccountMeta({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 py-3">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-sm font-medium">{value}</span>
    </div>
  );
}
