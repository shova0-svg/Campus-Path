import { Link } from "@tanstack/react-router";
import { BellRing } from "lucide-react";
import type { BannerSummary } from "@/lib/class-updates";

interface Props {
  /** The relevant update banner, or null when there is nothing to say. */
  banner: BannerSummary | null;
}

/**
 * The alert strip on Home.
 *
 * It appears only when an urgent or class-off update affects today or
 * tomorrow. When there is no relevant update it renders nothing at all, so
 * it takes no space on the page.
 */
export function HomeAlertStrip({ banner }: Props) {
  if (!banner) return null;

  const severe = banner.classOff || banner.urgent;

  return (
    <Link to="/updates" className="mt-3 block">
      <div
        className={`flex items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold ${
          severe
            ? "border-destructive/30 bg-destructive/10 text-destructive"
            : "border-primary/20 bg-primary-soft text-primary"
        }`}
      >
        <BellRing className="size-4 shrink-0" />
        <span className="truncate">{banner.label}</span>
      </div>
    </Link>
  );
}
