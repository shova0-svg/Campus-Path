import { Link } from "@tanstack/react-router";
import { Map as MapIcon, QrCode, ShoppingBag, type LucideIcon } from "lucide-react";

interface QuickAction {
  id: string;
  label: string;
  labelBn: string;
  to: string;
  icon: LucideIcon;
  /** The primary action gets the filled treatment. */
  primary?: boolean;
}

/**
 * The quick actions strip on Home (DESIGN.md §11.1).
 *
 * The three things a student reaches for most: scan the QR checkpoint they are
 * standing at, open the campus map, and visit the shop.
 */
const ACTIONS: QuickAction[] = [
  {
    id: "scan",
    label: "Scan QR",
    labelBn: "স্ক্যান",
    to: "/right-now",
    icon: QrCode,
    primary: true,
  },
  { id: "map", label: "Campus Map", labelBn: "ম্যাপ", to: "/right-now", icon: MapIcon },
  { id: "shop", label: "Shop", labelBn: "শপ", to: "/shop", icon: ShoppingBag },
];

export function QuickActions() {
  return (
    <section className="rounded-3xl border border-border bg-card p-5 shadow-[var(--shadow-card)]">
      <h2 className="text-sm font-semibold">দ্রুত কাজ / Quick actions</h2>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {ACTIONS.map((a) => {
          const Icon = a.icon;
          return (
            <Link
              key={a.id}
              to={a.to}
              className={
                a.primary
                  ? "flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl bg-primary px-2 py-3 text-center text-primary-foreground transition-transform hover:-translate-y-0.5"
                  : "flex min-h-20 flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-muted/40 px-2 py-3 text-center transition-colors hover:border-primary/40 hover:bg-muted/70"
              }
            >
              <Icon className="size-5" />
              <span className="text-[11px] font-semibold leading-tight">{a.label}</span>
              <span
                className={
                  a.primary
                    ? "font-bangla text-[10px] text-primary-foreground/75"
                    : "font-bangla text-[10px] text-muted-foreground"
                }
              >
                {a.labelBn}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
