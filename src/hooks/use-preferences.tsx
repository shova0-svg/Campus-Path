import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Language, TranslationKey } from "@/lib/i18n";
import { LANGUAGES, normalizeLanguage, translate } from "@/lib/i18n";
import type { Theme } from "@/lib/theme";
import { applyTheme, normalizeTheme, resolveTheme, THEME_STORAGE_KEY } from "@/lib/theme";
import { safeGet, safeRemove, safeSet } from "@/lib/storage";
import { useAuth } from "@/hooks/use-auth";
import {
  DEFAULT_SETTINGS,
  loadUserSettings,
  saveUserSettings,
  type UserSettings,
} from "@/lib/repo/account";

const LANGUAGE_STORAGE_KEY = "sohoj-rasta-language-v1";

interface PreferencesContextValue {
  language: Language;
  theme: Theme;
  resolvedTheme: "light" | "dark";
  settings: UserSettings;
  /** Translate a key into the active language. */
  t: (key: TranslationKey) => string;
  setLanguage: (language: Language) => void;
  /** Flip between English and Bangla. */
  toggleLanguage: () => void;
  setTheme: (theme: Theme) => void;
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
}

const PreferencesContext = createContext<PreferencesContextValue | null>(null);

function readStoredLanguage(): Language {
  const stored = safeGet(LANGUAGE_STORAGE_KEY);
  if (stored) return normalizeLanguage(stored);
  if (typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("bn"))
    return "bn";
  return "en";
}

function readStoredTheme(): Theme {
  const stored = safeGet(THEME_STORAGE_KEY);
  return stored ? normalizeTheme(stored) : "system";
}

/**
 * Language + theme preferences.
 *
 * The stored preference is applied immediately so the app never flashes the
 * wrong language, then the signed-in user's cloud copy replaces it.
 */
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [language, setLanguageState] = useState<Language>("en");
  const [theme, setThemeState] = useState<Theme>("system");
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);

  // First paint: apply whatever we already know before any network call.
  useEffect(() => {
    setLanguageState(readStoredLanguage());
    setThemeState(readStoredTheme());
    setHydrated(true);
  }, []);

  // Pull the signed-in user's cloud preferences once we know who they are.
  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setSettings(DEFAULT_SETTINGS);
      return;
    }
    let active = true;
    void loadUserSettings(user.id).then((remote) => {
      if (!active) return;
      setSettings(remote);
      setLanguageState(remote.language);
      setThemeState(remote.theme);
    });
    return () => {
      active = false;
    };
  }, [user, authLoading]);

  // Reflect language on the document so screen readers and the browser know.
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.lang = language;
  }, [language]);

  // Reflect theme, and keep "system" in step with the device setting.
  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system" || typeof window === "undefined") return;
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme("system");
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [theme]);

  const persistLanguage = useCallback(
    (next: Language) => {
      setLanguageState(next);
      safeSet(LANGUAGE_STORAGE_KEY, next);
      setSettings((prev) => ({ ...prev, language: next }));
      if (user) void saveUserSettings(user.id, { language: next }).catch(() => {});
    },
    [user],
  );

  const persistTheme = useCallback(
    (next: Theme) => {
      setThemeState(next);
      safeSet(THEME_STORAGE_KEY, next);
      setSettings((prev) => ({ ...prev, theme: next }));
      if (user) void saveUserSettings(user.id, { theme: next }).catch(() => {});
    },
    [user],
  );

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
      if (!user) return;
      const saved = await saveUserSettings(user.id, patch);
      setSettings(saved);
    },
    [user],
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      language,
      theme,
      resolvedTheme: resolveTheme(theme),
      settings,
      t: (key: TranslationKey) => translate(language, key),
      setLanguage: persistLanguage,
      toggleLanguage: () => persistLanguage(language === "en" ? "bn" : "en"),
      setTheme: persistTheme,
      updateSettings,
    }),
    [language, theme, settings, persistLanguage, persistTheme, updateSettings],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences(): PreferencesContextValue {
  const ctx = useContext(PreferencesContext);
  if (!ctx) throw new Error("usePreferences must be used inside PreferencesProvider");
  return ctx;
}

/** Convenience hook for components that only need the translator. */
export function useTranslation(): (key: TranslationKey) => string {
  return usePreferences().t;
}

export { LANGUAGES };
