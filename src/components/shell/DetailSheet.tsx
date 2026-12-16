import { Suspense, type ReactNode } from "react";
import { ResponsiveSheet } from "@/components/shell/ResponsiveSheet";
import { Skeleton } from "@/components/ui/skeleton";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  /** The sheet body. It is rendered only while the sheet is open. */
  children: ReactNode;
}

/**
 * The detail sheet on Home.
 *
 * A bottom sheet on a phone and a right-hand panel on a laptop, built on the
 * shared `ResponsiveSheet`, which already traps focus and closes on Escape.
 * The body is passed in already lazily loaded by the caller, so the Home
 * route bundle stays small.
 */
export function DetailSheet({ open, onOpenChange, title, children }: Props) {
  if (!open) return null;

  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      sheetWidth="sm:max-w-[480px]"
      className="max-h-[85vh] overflow-y-auto"
    >
      <Suspense fallback={<SheetSkeleton />}>{children}</Suspense>
    </ResponsiveSheet>
  );
}

/** The placeholder shown while a sheet's content is still downloading. */
export function SheetSkeleton() {
  return (
    <div className="space-y-3 pt-2" aria-hidden="true">
      <div className="h-4 w-2/3 animate-pulse rounded-full bg-primary/10" />
      <div className="h-24 animate-pulse rounded-2xl bg-primary/10" />
      <div className="h-24 animate-pulse rounded-2xl bg-primary/10" />
      <div className="h-24 animate-pulse rounded-2xl bg-primary/10" />
    </div>
  );
}
