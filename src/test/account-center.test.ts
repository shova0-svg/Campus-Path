import { describe, expect, it } from "vitest";
import {
  DICTIONARIES,
  LANGUAGES,
  LANGUAGE_LABELS,
  isLanguage,
  normalizeLanguage,
  pick,
  translate,
  type TranslationKey,
} from "@/lib/i18n";
import { THEMES, isTheme, normalizeTheme, resolveTheme } from "@/lib/theme";
import { fromRow, profileFromRow, DEFAULT_SETTINGS } from "@/lib/repo/account";
import { avatarPathFor, avatarUrl, AVATAR_MAX_BYTES } from "@/lib/avatar";

describe("i18n language selection", () => {
  it("defaults to English for unknown values", () => {
    expect(normalizeLanguage(undefined)).toBe("en");
    expect(normalizeLanguage(null)).toBe("en");
    expect(normalizeLanguage("fr")).toBe("en");
    expect(normalizeLanguage("")).toBe("en");
  });

  it("accepts only en and bn", () => {
    expect(isLanguage("en")).toBe(true);
    expect(isLanguage("bn")).toBe(true);
    expect(isLanguage("en-US")).toBe(false);
    expect(normalizeLanguage("bn")).toBe("bn");
  });

  it("offers exactly two languages", () => {
    expect(LANGUAGES).toEqual(["en", "bn"]);
  });

  it("labels each language in its own script", () => {
    expect(LANGUAGE_LABELS.en).toBe("English");
    expect(LANGUAGE_LABELS.bn).toBe("বাংলা");
  });
});

describe("i18n dictionaries are complete and total", () => {
  const enKeys = Object.keys(DICTIONARIES.en) as TranslationKey[];

  it("has a Bangla string for every English key", () => {
    const bnKeys = Object.keys(DICTIONARIES.bn) as TranslationKey[];
    const missing = enKeys.filter((key) => !bnKeys.includes(key));
    expect(missing).toEqual([]);
  });

  it("has no extra Bangla keys", () => {
    const bnKeys = Object.keys(DICTIONARIES.bn) as TranslationKey[];
    const extra = bnKeys.filter((key) => !enKeys.includes(key));
    expect(extra).toEqual([]);
  });

  it("gives every key a non-empty string in both languages", () => {
    for (const language of LANGUAGES) {
      for (const key of enKeys) {
        expect(translate(language, key).trim().length).toBeGreaterThan(0);
      }
    }
  });

  it("never returns the same text for both languages on a translated key", () => {
    // A couple of keys are intentionally identical (the language names themselves).
    const allowedIdentical = new Set<TranslationKey>(["languageEnglish", "languageBangla"]);
    for (const key of enKeys) {
      if (allowedIdentical.has(key)) continue;
      expect(translate("bn", key)).not.toBe(translate("en", key));
    }
  });

  it("falls back to English for an unknown language", () => {
    expect(translate("fr" as never, "profile")).toBe(DICTIONARIES.en.profile);
  });

  it("picks the active language from a pair", () => {
    expect(pick("bn", { en: "Name", bn: "নাম" })).toBe("নাম");
    expect(pick("en", { en: "Name", bn: "নাম" })).toBe("Name");
  });
});

describe("theme selection", () => {
  it("accepts only system, light and dark", () => {
    expect(isTheme("system")).toBe(true);
    expect(isTheme("light")).toBe(true);
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("sepia")).toBe(false);
  });

  it("falls back to system for unknown themes", () => {
    expect(normalizeTheme(undefined)).toBe("system");
    expect(normalizeTheme("neon")).toBe("system");
  });

  it("offers exactly three themes", () => {
    expect(THEMES).toEqual(["system", "light", "dark"]);
  });

  it("forces light and dark regardless of the device setting", () => {
    expect(resolveTheme("light")).toBe("light");
    expect(resolveTheme("dark")).toBe("dark");
  });
});

describe("account repo row mapping", () => {
  it("maps a settings row", () => {
    const result = fromRow({
      language: "bn",
      theme: "dark",
      notification_sound: false,
      push_reminders: true,
      marketing_emails: true,
    });
    expect(result.language).toBe("bn");
    expect(result.theme).toBe("dark");
    expect(result.notificationSound).toBe(false);
    expect(result.pushReminders).toBe(true);
    expect(result.marketingEmails).toBe(true);
  });

  it("normalises an out-of-range language or theme in a row", () => {
    const result = fromRow({
      language: "de",
      theme: "neon",
      notification_sound: true,
      push_reminders: true,
      marketing_emails: false,
    });
    expect(result.language).toBe("en");
    expect(result.theme).toBe("system");
  });

  it("defaults the language to English", () => {
    expect(DEFAULT_SETTINGS.language).toBe("en");
  });

  it("maps a profile row", () => {
    expect(
      profileFromRow({ display_name: "Rakib", avatar_path: "u/a.png", phone: "01700000000" }),
    ).toEqual({ displayName: "Rakib", avatarPath: "u/a.png", phone: "01700000000" });
    expect(profileFromRow({ display_name: "", avatar_path: "", phone: "" })).toEqual({
      displayName: "",
      avatarPath: "",
      phone: "",
    });
  });
});

describe("avatar paths and URLs", () => {
  it("puts every avatar inside its owner's folder", () => {
    const path = avatarPathFor("user-123", "avatar.jpg");
    expect(path.startsWith("user-123/")).toBe(true);
  });

  it("strips unsafe characters from the file name", () => {
    const path = avatarPathFor("user-123", "../../etc/passwd");
    expect(path.startsWith("user-123/")).toBe(true);
    expect(path.includes("..")).toBe(false);
  });

  it("returns an empty string for a missing avatar", () => {
    expect(avatarUrl("")).toBe("");
    expect(avatarUrl(null)).toBe("");
    expect(avatarUrl(undefined)).toBe("");
    expect(avatarUrl("   ")).toBe("");
  });

  it("keeps an absolute URL untouched", () => {
    expect(avatarUrl("https://example.com/a.png")).toBe("https://example.com/a.png");
  });

  it("caps avatars at 2 MB", () => {
    expect(AVATAR_MAX_BYTES).toBe(2 * 1024 * 1024);
  });
});
