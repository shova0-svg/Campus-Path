import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface Props {
  children: ReactNode;
  className?: string;
  /** Extra space below the content, above the phone bottom bar. */
  bottomSpace?: boolean;
}

/**
 * The standard page frame for a signed-in screen (DESIGN.md §7.1).
 *
 * The content column is centred inside a container that stops growing at
 * 1280px, so a wide desktop never shows a stretched single column. The
 * gutter grows with the breakpoint.
 *
 * Phase B applies the frame; the screens inside it keep their own layout
 * until Phases C and D restructure them.
 */
export function PageFrame({ children, className, bottomSpace = true }: Props) {
  return (
    <div
      className={cn(
        "bg-desk min-h-dvh",
        bottomSpace ? "pb-[calc(5.5rem+env(safe-area-inset-bottom))]" : "pb-8",
        className,
      )}
    >
      <div className="shell-container py-6">{children}</div>
    </div>
  );
}
