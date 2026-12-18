import { Link } from "@tanstack/react-router";
import {
  BellRing,
  CalendarDays,
  type LucideIcon,
  Map as MapIcon,
  QrCode,
  ScanSearch,
  Users,
  UserRound,
} from "lucide-react";
import { bnNumber } from "@/lib/routine-countdown";
import type { PanelId } from "@/lib/home-panels";
import { cn } from "@/lib/utils";

interface Tile {
  id: string;
  /** The Bangla label, the primary line. */
  label: string;
  /** The small muted English caption. */
  caption: string;
  icon: LucideIcon;
  /** The tint of the icon circle. */
  tone: string;
  /** The live line under the caption, when the data is known. */
  detail?: string | null;
  /** A badge in the corner, when the data is known. */
  badge?: number | null;
  /** Where the tile goes. */
  to?: string;
  /** Opens a sheet instead of navigating. */
  panel?: PanelId;
  /** Opens the QR scanner directly. */
  onScan?: () => void;
}

interface Props {
  /** How many classes are on today's timetable; null while unknown. */
  routineCount: number | null;
  /** How many class updates have not been read. */
  unreadCount: number;
  /** How many classes are running on campus right now. */
  liveCount: number;
  /** How many notices are new; null while unknown. */
  noticeCount: number | null;
  onOpenPanel: (panel: PanelId) => void;
  onScan: () => void;
}

/**
 * The tile grid on Home (DESIGN.md §11.1).
 *
 * Eight small tiles, each one tap from Home. Every tile is a real button or
 * link, carries an `aria-label` that includes its live information, and shows
 * a skeleton rather than a made-up number while its data is still unknown.
 *
 * The tiles deliberately do not duplicate a bottom-navigation destination:
 * Shop, Profile, Admin, CR and AI stay in the navigation.
 */
export function HomeTiles({
  routineCount,
  unreadCount,
  liveCount,
  noticeCount,
  onOpenPanel,
  onScan,
}: Props) {
  const tiles: Tile[] = [
    {
      id: "routine",
      label: "আজকের রুটিন",
      caption: "Routine",
      icon: CalendarDays,
      tone: "bg-primary-soft text-primary",
      detail: routineCount === null ? null : `${bnNumber(routineCount)}টি ক্লাস`,
      // The routine has no route of its own; it opens in a sheet.
      panel: "routine",
    },
    {
      id: "updates",
      label: "ক্লাস আপডেট",
      caption: "Updates",
      icon: BellRing,
      tone: "bg-emerald-soft text-emerald",
      detail: unreadCount > 0 ? `${bnNumber(unreadCount)}টি নতুন` : "সব দেখা হয়েছে",
      badge: unreadCount > 0 ? unreadCount : null,
      to: "/updates",
    },
    {
      id: "scan",
      label: "স্ক্যান QR",
      caption: "Scan QR",
      icon: QrCode,
      tone: "bg-primary-soft text-primary",
      onScan: onScan,
    },
    {
      id: "map",
      label: "ক্যাম্পাস ম্যাপ",
      caption: "Campus map",
      icon: MapIcon,
      tone: "bg-emerald-soft text-emerald",
      panel: "map",
    },
    {
      id: "teachers",
      label: "শিক্ষক",
      caption: "Teachers",
      icon: UserRound,
      tone: "bg-muted text-muted-foreground",
      to: "/teachers",
    },
    {
      id: "live",
      label: "এখন ক্যাম্পাসে",
      caption: "Live now",
      icon: Users,
      tone: "bg-emerald-soft text-emerald",
      detail: liveCount > 0 ? `${bnNumber(liveCount)}টি চলছে` : "এখন ক্লাস নেই",
      badge: liveCount > 0 ? liveCount : null,
      panel: "live",
    },
    {
      id: "notices",
      label: "নোটিশ",
      caption: "Notices",
      icon: BellRing,
      tone: "bg-muted text-muted-foreground",
      detail:
        noticeCount === null
          ? null
          : noticeCount > 0
            ? `${bnNumber(noticeCount)}টি নতুন`
            : "নতুন নেই",
      badge: noticeCount && noticeCount > 0 ? noticeCount : null,
      panel: "notices",
    },
    {
      id: "places",
      label: "জায়গা খুঁজুন",
      caption: "Places",
      icon: ScanSearch,
      tone: "bg-primary-soft text-primary",
      panel: "places",
    },
  ];

  return (
    // `items-start` keeps each row at the tiles' own height, so a tile with no
    // live value does not sit in a box stretched to its neighbours.
    //
    // The column count follows the viewport, not the width of the tile grid:
    // two on a phone, three from 600px, four from a laptop up, where the
    // status card has moved above the grid and the tiles have the whole
    // content column to themselves.
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] items-start gap-2.5 min-[600px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[repeat(4,minmax(0,1fr))] lg:gap-4">
      {tiles.map((tile) => (
        <TileButton key={tile.id} tile={tile} onOpenPanel={onOpenPanel} />
      ))}
    </div>
  );
}

/** One tile: a real button or link, sized for the thumb. */
function TileButton({ tile, onOpenPanel }: { tile: Tile; onOpenPanel: (panel: PanelId) => void }) {
  const Icon = tile.icon;

  // The accessible name carries the live information, so a screen reader
  // announces "Routine, 3 classes today" instead of just the label.
  const ariaLabel = [tile.label, tile.caption, tile.detail].filter(Boolean).join(", ");

  const content = (
    <>
      <span className="flex items-start justify-between gap-2 lg:shrink-0">
        {/* On a phone the icon sits in a tinted square, which is what makes a
            small tile readable at arm's length. On a desktop grid it is a plain
            glyph: eight tinted squares in four colours read as decoration
            rather than as navigation. */}
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-xl",
            tile.tone,
            "lg:size-5 lg:rounded-none lg:bg-transparent lg:text-muted-foreground",
          )}
        >
          <Icon className="size-5 lg:size-4" />
        </span>
        {/* The badge repeats the number the live line already says. On a
            desktop grid the live line is always in view, so the badge is
            dropped rather than shown twice. */}
        {tile.badge ? (
          <span className="rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold text-destructive-foreground lg:hidden">
            {bnNumber(tile.badge)}
          </span>
        ) : null}
      </span>
      {/* One wrapper for the three text lines, so from a laptop up they stay
          stacked beside the glyph instead of each becoming its own column. */}
      <span className="mt-2.5 block min-w-0 lg:mt-0 lg:flex-1">
        <span className="block min-w-0 break-words text-[15px] font-semibold leading-tight">
          {tile.label}
        </span>
        <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
          {tile.caption}
        </span>
        {tile.detail === null ? (
          // The data is still loading: a placeholder of the same height, never
          // a made-up number.
          <span className="mt-1 block h-3 w-16 animate-pulse rounded-full bg-primary/10" />
        ) : (
          <span className="mt-1 block truncate text-[11px] font-medium text-primary">
            {tile.detail}
          </span>
        )}
      </span>
    </>
  );

  // The grid stretches a tile to the height of its row, which on a wide
  // screen is taller than the tile needs. Centring the content in that box
  // keeps the tile from looking half-empty.
  //
  // From a laptop up the tile becomes a row — glyph, then the three lines —
  // and loses its shadow: eight shadowed cards compete with the status card,
  // which is the one thing on the page that should stand out.
  const className =
    "flex min-w-0 min-h-[7.5rem] flex-col justify-center rounded-2xl border border-border bg-card p-3 text-left shadow-[var(--shadow-card)] transition-colors hover:border-primary/30 hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[0.98] lg:min-h-[6.25rem] lg:flex-row lg:items-center lg:justify-start lg:gap-3.5 lg:rounded-xl lg:p-4 lg:shadow-none";

  if (tile.onScan) {
    return (
      <button type="button" onClick={tile.onScan} aria-label={ariaLabel} className={className}>
        {content}
      </button>
    );
  }

  if (tile.panel) {
    return (
      <button
        type="button"
        onClick={() => onOpenPanel(tile.panel!)}
        aria-label={ariaLabel}
        className={className}
      >
        {content}
      </button>
    );
  }

  return (
    <Link to={tile.to!} aria-label={ariaLabel} className={className}>
      {content}
    </Link>
  );
}
