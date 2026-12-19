import { Link } from "@tanstack/react-router";
import { Download, Languages, Search, Sparkles, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LanguageToggle } from "@/components/sohoj/LanguageToggle";
import { usePreferences } from "@/hooks/use-preferences";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { OPEN_AI_EVENT } from "@/lib/shell-events";
import { cn } from "@/lib/utils";

interface Props {
  /** Hides the inline search field on tablet, where space is tight. */
  compact?: boolean;
  onSearchClick?: () => void;
}

/**
 * The desktop/tablet top bar: global search, install and account controls.
 *
 * The bar is sticky and sits above the scrollable content column, so it stays
 * reachable on long pages.
 */
export function AppTopBar({ compact = false, onSearchClick }: Props) {
  const { t } = usePreferences();
  const install = useInstallPrompt();

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      {compact ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onSearchClick}
          aria-label={t("navSearch")}
          className="h-10 w-10 p-0"
        >
          <Search className="size-4" aria-hidden="true" />
        </Button>
      ) : (
        // A button, not a div: it has to be reachable by mouse and keyboard,
        // and it has to announce itself as the search control it is. The
        // placeholder text stays inside it so the bar still reads as a field.
        <button
          type="button"
          onClick={onSearchClick}
          aria-label={t("navSearch")}
          className="flex h-10 min-w-0 max-w-md flex-1 items-center gap-2.5 rounded-xl border border-border bg-background px-3.5 text-left text-muted-foreground transition-colors hover:border-border-strong hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate text-sm">{t("navSearchPlaceholder")}</span>
          {/* The shortcut is a hint for the eye only — the button already
              announces itself as the search control. */}
          <kbd
            aria-hidden="true"
            className="ml-auto hidden shrink-0 rounded-md border border-border bg-muted px-1.5 py-0.5 font-sans text-2xs font-semibold text-muted-foreground lg:inline-block"
          >
            ⌘K
          </kbd>
        </button>
      )}

      <div className="ml-auto flex shrink-0 items-center gap-2">
        {install.canPrompt && (
          <Button type="button" variant="outline" size="sm" onClick={install.install}>
            <Download className="size-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t("navInstall")}</span>
            <span className="sr-only sm:hidden">{t("navInstall")}</span>
          </Button>
        )}

        {/* The phone reaches the AI from the bottom bar; this bar is only rendered on
            tablet and wider, so this is the desktop trigger. It dispatches the same
            event the tab does — the drawer is mounted once at the shell root. */}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t("askAi")}
          title={t("askAi")}
          onClick={() => window.dispatchEvent(new Event(OPEN_AI_EVENT))}
          className="h-10 w-10 rounded-full p-0"
        >
          <Sparkles className="size-4 text-emerald" aria-hidden="true" />
        </Button>

        <LanguageToggle showLabel={false} variant="ghost" className="h-10 w-10 p-0" />

        <Button
          asChild
          variant="ghost"
          size="sm"
          aria-label={t("navAccount")}
          className="h-10 w-10 rounded-full p-0"
        >
          <Link to="/student">
            <UserRound className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </header>
  );
}
