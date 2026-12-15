/**
 * Appearance (theme) helpers.
 *
 * `system` follows `prefers-color-scheme`; `light` and `dark` force the mode.
 * The class is written on <html> because the Tailwind dark variant is
 * `@custom-variant dark (&:is(.dark *))`.
 */

export type Theme = "system" | "light" | "dark";

export const THEMES: Theme[] = ["system", "light", "dark"];

export function isTheme(value: unknown): value is Theme {
  return value === "system" || value === "light" || value === "dark";
}

export function normalizeTheme(value: unknown): Theme {
  return isTheme(value) ? value : "system";
}

export const THEME_STORAGE_KEY = "sohoj-rasta-theme-v1";

function prefersDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

/** The theme that is actually on screen right now. */
export function resolveTheme(theme: Theme): "light" | "dark" {
  if (theme === "light") return "light";
  if (theme === "dark") return "dark";
  return prefersDark() ? "dark" : "light";
}

/** Apply a theme to the document root. Safe to call during SSR (no-op). */
export function applyTheme(theme: Theme): void {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(theme);
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.style.colorScheme = resolved;
}
