import { type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { LanguageToggle } from "@/components/sohoj/LanguageToggle";
import { usePreferences } from "@/hooks/use-preferences";
import { cn } from "@/lib/utils";

/**
 * Shared shell for every Account Center screen: a back link, the title and
 * the language toggle. Mobile-first — the toggle stays reachable with one tap.
 */
export function AccountShell({
  title,
  subtitle,
  backTo = "/student",
  backLabel,
  children,
  headerExtra,
}: {
  title: string;
  subtitle?: string;
  backTo?: string;
  backLabel?: string;
  children: ReactNode;
  headerExtra?: ReactNode;
}) {
  const { t } = usePreferences();

  return (
    <div className="bg-desk min-h-dvh px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-5">
      <main className="mx-auto w-full max-w-md space-y-5 md:max-w-2xl">
        <header className="flex items-center gap-2">
          <Link to={backTo} aria-label={backLabel ?? t("backToAccount")}>
            <Button variant="ghost" size="sm" className="-ml-2 gap-1 text-muted-foreground">
              <ArrowLeft /> <span>{backLabel ?? t("back")}</span>
            </Button>
          </Link>
          <div className="ml-auto flex items-center gap-1.5">
            {headerExtra}
            <LanguageToggle />
          </div>
        </header>

        <div className="space-y-1 px-1">
          <h1 className="font-display text-xl font-semibold">{title}</h1>
          {subtitle ? <p className="text-xs text-muted-foreground">{subtitle}</p> : null}
        </div>

        {children}
      </main>
    </div>
  );
}

/** A titled card that holds one settings form. */
export function SettingsCard({
  title,
  description,
  children,
  className,
}: {
  title?: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "space-y-4 rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)]",
        className,
      )}
    >
      {title ? (
        <div className="space-y-1">
          <h2 className="text-sm font-semibold">{title}</h2>
          {description ? <p className="text-[11px] text-muted-foreground">{description}</p> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** A labelled switch row, used across the settings screens. */
export function SwitchRow({
  icon,
  label,
  hint,
  checked,
  onCheckedChange,
  disabled,
}: {
  icon?: ReactNode;
  label: string;
  hint?: string;
  checked: boolean;
  onCheckedChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        {icon ? (
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{label}</p>
          {hint ? <p className="text-[11px] text-muted-foreground">{hint}</p> : null}
        </div>
      </div>
      <Switch checked={checked} onCheckedChange={onCheckedChange} disabled={disabled} />
    </div>
  );
}
