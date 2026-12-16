import { cn } from "@/lib/utils";

interface Props {
  variant?: "icon" | "full";
  /** Icon height in pixels. */
  size?: number;
  className?: string;
  showTagline?: boolean;
  /**
   * Marks the mark as decorative. Use it whenever the wordmark is already in
   * the surrounding text — a screen reader would otherwise read "Campus Path"
   * twice.
   */
  decorative?: boolean;
}

/**
 * Campus Path brand mark. Uses the uploaded square icon plus live text so the
 * wordmark inherits light/dark colors. The fixed-color horizontal SVG is only
 * for light-background print/share use (README, og:image), never the app UI.
 */
export function Logo({
  variant = "full",
  size = 40,
  className,
  showTagline = false,
  decorative = false,
}: Props) {
  const alt = decorative ? "" : "Campus Path";

  if (variant === "icon") {
    return (
      <img
        src="/brand/campus-path-icon.svg"
        alt={alt}
        width={size}
        height={size}
        className={cn("shrink-0", className)}
      />
    );
  }

  return (
    // No aria-label here: the wordmark text below already reads "Campus Path",
    // so the visible text can be the accessible name. An aria-label that does
    // not contain the visible text is a WCAG 2.5.3 failure.
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <img
        src="/brand/campus-path-icon.svg"
        alt={alt}
        width={size}
        height={size}
        className="shrink-0"
      />
      <span className="flex min-w-0 flex-col leading-none">
        <span
          className="whitespace-nowrap font-display leading-tight tracking-tight"
          style={{ fontSize: Math.max(15, size * 0.45) }}
        >
          <span className="font-light text-foreground">Campus </span>
          <span className="font-bold text-[#C9962F] dark:text-[#F0CC76]">Path</span>
        </span>
        {showTagline && (
          <span className="mt-1 flex flex-col gap-0.5">
            <span className="text-[10px] font-medium tracking-wide text-muted-foreground">
              Find your way on campus
            </span>
            <span className="font-bangla text-[10px] text-muted-foreground">
              ক্যাম্পাসে নিজের পথ খুঁজে নিন
            </span>
          </span>
        )}
      </span>
    </span>
  );
}
