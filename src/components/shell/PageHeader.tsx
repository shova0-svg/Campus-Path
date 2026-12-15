import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface Props {
  title: ReactNode;
  /** Supporting line under the title, usually the Bangla context. */
  subtitle?: ReactNode;
  /** Buttons or controls aligned to the right. */
  actions?: ReactNode;
  /** A back link shown above the title on phone. */
  back?: ReactNode;
  className?: string;
}

/**
 * The standard page header (DESIGN.md §7.3).
 *
 * The same component is used at every breakpoint so the vertical rhythm and
 * the type hierarchy stay identical from phone to wide desktop.
 */
export function PageHeader({ title, subtitle, actions, back, className }: Props) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {back}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[20px] font-bold leading-tight tracking-tight text-foreground sm:text-[24px]">
            {title}
          </h1>
          {subtitle ? (
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </div>
    </div>
  );
}
