import { useEffect, useState } from "react";
import { ClipboardCheck, House, ShieldCheck, Sparkles, Store, UserRound } from "lucide-react";
import { usePreferences } from "@/hooks/use-preferences";
import type { TranslationKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type BottomTabId = "home" | "ai" | "shop" | "cr" | "profile" | "admin";

interface Tab {
  id: BottomTabId;
  labelKey: TranslationKey;
  /**
   * Optional tooltip for a tab whose visible label is too terse to stand
   * alone ("AI"). It is a tooltip only: an `aria-label` here would replace
   * the accessible name with text that does not contain the visible word,
   * which is the axe `label-content-name-mismatch` rule.
   */
  titleKey?: TranslationKey;
  icon: typeof House;
  /** Opens a panel over the current screen instead of navigating. */
  opensPanel?: boolean;
}

const TABS: Tab[] = [
  { id: "home", labelKey: "navHome", icon: House },
  { id: "ai", labelKey: "navAi", titleKey: "askAi", icon: Sparkles, opensPanel: true },
  { id: "shop", labelKey: "navShop", icon: Store },
  { id: "cr", labelKey: "navCr", icon: ClipboardCheck },
  { id: "profile", labelKey: "navProfile", icon: UserRound },
  {
    id: "admin",
    labelKey: "navAdmin",
    icon: ShieldCheck,
    opensPanel: true,
  },
];

interface Props {
  active: BottomTabId;
  isAdmin: boolean;
  isCr: boolean;
  onSelect: (id: BottomTabId) => void;
}

/** Hide the bar while an on-screen keyboard shrinks the visual viewport. */
function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setOpen(viewport.height < window.innerHeight - 120);
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);
  return open;
}

export function BottomTabBar({ active, isAdmin, isCr, onSelect }: Props) {
  const keyboardOpen = useKeyboardOpen();
  const { t } = usePreferences();
  if (keyboardOpen) return null;

  const showCr = isCr || isAdmin;
  const tabs = TABS.filter((t) => t.id !== "admin" || isAdmin).filter(
    (t) => t.id !== "cr" || showCr,
  );

  return (
    <div className="pointer-events-none fixed bottom-[calc(0.75rem+env(safe-area-inset-bottom))] left-1/2 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2">
      <nav
        aria-label="Bottom navigation"
        className="animate-rise pointer-events-auto w-full rounded-[1.75rem] border border-border bg-card/90 p-1.5 shadow-[var(--shadow-float)] backdrop-blur-xl"
      >
        <ul className="flex items-stretch justify-around">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected = active === tab.id;
            return (
              <li key={tab.id} className="min-w-0 flex-1">
                <button
                  type="button"
                  // The visible label is the accessible name. An `aria-label` that
                  // merely repeats it duplicates the visible text and trips the axe
                  // `label-content-name-mismatch` rule; an `aria-label` that does
                  // not repeat it (a fuller "Ask Campus AI" for a visible "AI")
                  // is just as bad, because the visible word must be part of the
                  // accessible name. A tab whose visible word is too terse gets a
                  // `title` tooltip instead, which leaves the name untouched.
                  title={tab.titleKey ? t(tab.titleKey) : undefined}
                  // A panel opens over the current screen, so it is never "the current
                  // page" — marking it current made a screen reader announce a page that
                  // did not change.
                  aria-current={selected && !tab.opensPanel ? "page" : undefined}
                  onClick={() => onSelect(tab.id)}
                  className={cn(
                    "flex w-full min-w-0 flex-col items-center gap-0.5 rounded-2xl px-0.5 py-2 text-[9px] font-semibold transition-all active:scale-[0.96] sm:px-1 sm:text-[10px]",
                    selected
                      ? "bg-emerald-soft text-emerald"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon className="size-[18px] shrink-0 sm:size-5" aria-hidden="true" />
                  <span className="w-full truncate text-center">{t(tab.labelKey)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
