import type { Language } from "@/lib/i18n";
import type { Theme } from "@/lib/theme";
import { normalizeLanguage } from "@/lib/i18n";
import { normalizeTheme } from "@/lib/theme";
import { db } from "./client";

export interface UserSettings {
  language: Language;
  theme: Theme;
  notificationSound: boolean;
  pushReminders: boolean;
  marketingEmails: boolean;
}

type Row = {
  language: string;
  theme: string;
  notification_sound: boolean;
  push_reminders: boolean;
  marketing_emails: boolean;
};

export const DEFAULT_SETTINGS: UserSettings = {
  language: "en",
  theme: "system",
  notificationSound: true,
  pushReminders: true,
  marketingEmails: false,
};

export function fromRow(row: Row): UserSettings {
  return {
    language: normalizeLanguage(row["language"]),
    theme: normalizeTheme(row["theme"]),
    notificationSound: row["notification_sound"] !== false,
    pushReminders: row["push_reminders"] !== false,
    marketingEmails: row["marketing_emails"] === true,
  };
}

function toRow(patch: Partial<UserSettings>) {
  const row: Record<string, unknown> = {};
  if (patch.language !== undefined) row["language"] = patch.language;
  if (patch.theme !== undefined) row["theme"] = patch.theme;
  if (patch.notificationSound !== undefined) row["notification_sound"] = patch.notificationSound;
  if (patch.pushReminders !== undefined) row["push_reminders"] = patch.pushReminders;
  if (patch.marketingEmails !== undefined) row["marketing_emails"] = patch.marketingEmails;
  return row;
}

/** Read the signed-in user's settings, falling back to defaults on any error. */
export async function loadUserSettings(userId: string): Promise<UserSettings> {
  const { data, error } = await db
    .from("user_settings")
    .select("language, theme, notification_sound, push_reminders, marketing_emails")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) return DEFAULT_SETTINGS;
  return fromRow(data as Row);
}

/** Patch the user's settings row. Creates the row if it is missing. */
export async function saveUserSettings(
  userId: string,
  patch: Partial<UserSettings>,
): Promise<UserSettings> {
  const { data, error } = await db
    .from("user_settings")
    .upsert({ id: userId, ...toRow(patch) })
    .select("language, theme, notification_sound, push_reminders, marketing_emails")
    .maybeSingle();
  if (error) throw error;
  return data ? fromRow(data as Row) : { ...DEFAULT_SETTINGS, ...patch };
}

/** The signed-in user's display name, photo path and phone. */
export interface AccountProfile {
  displayName: string;
  avatarPath: string;
  phone: string;
}

export const EMPTY_PROFILE: AccountProfile = {
  displayName: "",
  avatarPath: "",
  phone: "",
};

type ProfileRow = {
  display_name: string;
  avatar_path: string;
  phone: string;
};

export function profileFromRow(row: ProfileRow): AccountProfile {
  return {
    displayName: row["display_name"] ?? "",
    avatarPath: row["avatar_path"] ?? "",
    phone: row["phone"] ?? "",
  };
}

export async function loadAccountProfile(userId: string): Promise<AccountProfile> {
  const { data, error } = await db
    .from("profiles")
    .select("display_name, avatar_path, phone")
    .eq("id", userId)
    .maybeSingle();
  if (error || !data) return EMPTY_PROFILE;
  return profileFromRow(data as ProfileRow);
}

export async function saveAccountProfile(
  userId: string,
  patch: Partial<AccountProfile>,
): Promise<AccountProfile> {
  const row: Record<string, unknown> = {};
  if (patch.displayName !== undefined) row["display_name"] = patch.displayName;
  if (patch.avatarPath !== undefined) row["avatar_path"] = patch.avatarPath;
  if (patch.phone !== undefined) row["phone"] = patch.phone;
  const { data, error } = await db
    .from("profiles")
    .upsert({ id: userId, ...row })
    .select("display_name, avatar_path, phone")
    .maybeSingle();
  if (error) throw error;
  return data ? profileFromRow(data as ProfileRow) : { ...EMPTY_PROFILE, ...patch };
}
