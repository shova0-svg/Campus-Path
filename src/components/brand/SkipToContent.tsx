import { cn } from "@/lib/utils";

interface Props {
  /** The id of the element the skip link moves focus to. */
  targetId: string;
  /** The visible text of the link. */
  label: string;
  className?: string;
}

/**
 * The keyboard "skip to content" link.
 *
 * It is the first thing in the tab order on a page and is visually hidden
 * until it takes focus. Without it a keyboard user has to tab through every
 * navigation link on every page before reaching the content (WCAG 2.4.1).
 *
 * The link targets an element by id, and that element must be focusable, so
 * it is given `tabIndex={-1}`.
 */
export function SkipToContent({ targetId, label, className }: Props) {
  return (
    <a
      href={`#${targetId}`}
      className={cn(
        "sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50",
        "focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm",
        "focus:font-semibold focus:text-primary-foreground",
        className,
      )}
    >
      {label}
    </a>
  );
}
