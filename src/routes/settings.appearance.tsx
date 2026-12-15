import { createFileRoute } from "@tanstack/react-router";
import { Check, Laptop, Languages, Moon, Sun } from "lucide-react";
import { AccountShell, SettingsCard } from "@/components/sohoj/AccountShell";
import { usePreferences } from "@/hooks/use-preferences";
import type { Language } from "@/lib/i18n";
import type { Theme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/settings/appearance")({
  head: () => ({ meta: [{ title: "Appearance — Campus Path" }] }),
  component: AppearanceSettingsPage,
});

const THEME_OPTIONS: { value: Theme; icon: typeof Sun }[] = [
  { value: "system", icon: Laptop },
  { value: "light", icon: Sun },
  { value: "dark", icon: Moon },
];

const LANGUAGE_OPTIONS: { value: Language; native: string }[] = [
  { value: "en", native: "English" },
  { value: "bn", native: "বাংলা" },
];

function AppearanceSettingsPage() {
  const { t, theme, setTheme, language, setLanguage } = usePreferences();

  return (
    <AccountShell title={t("appearanceTitle")} subtitle={t("appearanceIntro")}>
      <SettingsCard title={t("theme")}>
        <div className="grid grid-cols-3 gap-2">
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const selected = theme === option.value;
            const hint =
              option.value === "system"
                ? t("themeSystemHint")
                : option.value === "light"
                  ? t("themeLightHint")
                  : t("themeDarkHint");
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setTheme(option.value)}
                aria-pressed={selected}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-center transition-colors",
                  selected
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-border bg-muted/40 text-muted-foreground hover:bg-muted",
                )}
              >
                <Icon className="size-5" />
                <span className="text-[11px] font-semibold">
                  {option.value === "system"
                    ? t("themeSystem")
                    : option.value === "light"
                      ? t("themeLight")
                      : t("themeDark")}
                </span>
                <span className="text-[10px] leading-tight opacity-80">{hint}</span>
                {selected ? <Check className="size-3.5" /> : null}
              </button>
            );
          })}
        </div>
      </SettingsCard>

      <SettingsCard title={t("appLanguage")}>
        <div className="grid grid-cols-2 gap-2">
          {LANGUAGE_OPTIONS.map((option) => {
            const selected = language === option.value;
            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setLanguage(option.value)}
                aria-pressed={selected}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-2xl border p-3 transition-colors",
                  selected
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-border bg-muted/40 text-muted-foreground hover:bg-muted",
                )}
              >
                <Languages className="size-4" />
                <span className="text-sm font-semibold">{option.native}</span>
                {selected ? <Check className="size-3.5" /> : null}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-muted-foreground">{t("languageNote")}</p>
      </SettingsCard>
    </AccountShell>
  );
}
