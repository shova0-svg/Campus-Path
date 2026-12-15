import { Languages } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePreferences } from "@/hooks/use-preferences";
import { cn } from "@/lib/utils";

/**
 * Switches the whole app between English and Bangla.
 *
 * The label is written in the language you are switching *to*, so the button
 * always tells you what it does.
 */
export function LanguageToggle({
  className,
  showLabel = true,
  variant = "outline",
}: {
  className?: string;
  showLabel?: boolean;
  variant?: "outline" | "ghost" | "emerald";
}) {
  const { language, toggleLanguage, t } = usePreferences();
  const nextLabel = language === "en" ? "বাংলা" : "English";

  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      onClick={toggleLanguage}
      aria-label={`${t("language")}: ${nextLabel}`}
      title={`${t("language")}: ${nextLabel}`}
      className={cn("gap-1.5", className)}
    >
      <Languages className="size-4" />
      {showLabel ? <span className="font-semibold">{nextLabel}</span> : null}
    </Button>
  );
}
