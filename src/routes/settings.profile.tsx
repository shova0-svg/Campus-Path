import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Camera, Check, Trash2, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AccountShell, SettingsCard } from "@/components/sohoj/AccountShell";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/use-auth";
import { usePreferences } from "@/hooks/use-preferences";
import { avatarUrl, deleteAvatar, uploadAvatar } from "@/lib/avatar";
import { loadAccountProfile, saveAccountProfile } from "@/lib/repo/account";
import { describeSaveError } from "@/lib/save-error";
import { toast } from "sonner";

export const Route = createFileRoute("/settings/profile")({
  head: () => ({ meta: [{ title: "Edit profile — Campus Path" }] }),
  component: EditProfilePage,
});

const NAME_MAX = 60;

function initials(name: string, email: string): string {
  const source = name.trim() || email.split("@")[0] || "?";
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const second = parts[1]?.[0] ?? "";
  if (first && second) return (first + second).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export function EditProfilePage() {
  const { user, displayName, setDisplayName: publishDisplayName } = useAuth();
  const { t } = usePreferences();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarPath, setAvatarPath] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);

  // The last saved values, so the Save button can be disabled while nothing
  // has changed.
  const [savedName, setSavedName] = useState("");
  const [savedPhone, setSavedPhone] = useState("");

  // The user id, not the user object, so a re-created identity object cannot
  // re-trigger the load.
  const userId = user?.id ?? "";
  useEffect(() => {
    if (!userId) return;
    let active = true;
    void loadAccountProfile(userId).then((row) => {
      if (!active) return;
      setName(row.displayName);
      setPhone(row.phone);
      setAvatarPath(row.avatarPath);
      setSavedName(row.displayName);
      setSavedPhone(row.phone);
    });
    return () => {
      active = false;
    };
  }, [userId]);

  async function handleUpload(file: File | undefined) {
    if (!file || !user) return;
    setUploading(true);
    const result = await uploadAvatar(user.id, file);
    setUploading(false);
    if (!result.ok) {
      toast.error(
        result.reason === "type"
          ? "JPG, PNG or WebP only"
          : result.reason === "size"
            ? "Photo must be 2 MB or smaller"
            : "Upload failed",
      );
      return;
    }
    setAvatarPath(result.path);
    // The photo and the name are saved independently: a failed photo write
    // must not stop the name from being saved, and the other way round.
    try {
      await saveAccountProfile(user.id, { avatarPath: result.path });
      toast.success(t("photoSaved"));
    } catch (error) {
      toast.error(describeSaveError(error));
    }
  }

  async function handleRemovePhoto() {
    if (!user) return;
    await deleteAvatar(avatarPath);
    setAvatarPath("");
    try {
      await saveAccountProfile(user.id, { avatarPath: "" });
      toast.success(t("photoRemoved"));
    } catch (error) {
      toast.error(describeSaveError(error));
    }
  }

  async function handleSave() {
    if (!user) return;
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error(t("nameRequired"));
      return;
    }
    if (trimmed.length > NAME_MAX) {
      toast.error(t("nameTooLong"));
      return;
    }
    setSaving(true);
    try {
      await saveAccountProfile(user.id, { displayName: trimmed, phone: phone.trim() });
      setSavedName(trimmed);
      setSavedPhone(phone.trim());
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
      toast.success(`${t("profileSaved")} / প্রোফাইল সেভ হয়েছে`);
      // The name is shown in the account header and the Home greeting, which
      // read it from the auth context. Refreshing it here means the new name
      // appears everywhere straight away, without a reload.
      publishDisplayName(trimmed);
    } catch (error) {
      toast.error(describeSaveError(error));
    } finally {
      setSaving(false);
    }
  }

  const email = user?.email ?? "";
  const avatarSrc = avatarUrl(avatarPath);
  const unchanged = name.trim() === savedName.trim() && phone.trim() === savedPhone.trim();

  return (
    <AccountShell title={t("editProfileTitle")}>
      <SettingsCard>
        <div className="flex items-center gap-4 lg:gap-5">
          <Avatar className="size-20 shrink-0 border border-border lg:size-16">
            {avatarSrc ? <AvatarImage src={avatarSrc} alt="" /> : null}
            <AvatarFallback className="bg-primary-soft text-lg font-semibold text-primary">
              {initials(name || displayName || "", email)}
            </AvatarFallback>
          </Avatar>
          {/* From a laptop up the two photo actions sit side by side at their
              own width. Stacked and stretched to the panel they read as two
              full-width bars beside an 80px avatar. */}
          <div className="min-w-0 flex-1 space-y-2 lg:flex lg:items-center lg:gap-2 lg:space-y-0">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => {
                void handleUpload(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full gap-2 lg:w-auto"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              <Camera className="size-4" />
              {uploading ? t("saving") : avatarPath ? t("changePhoto") : t("uploadPhoto")}
            </Button>
            {avatarPath ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full gap-2 text-destructive hover:text-destructive lg:w-auto"
                onClick={() => void handleRemovePhoto()}
              >
                <Trash2 className="size-4" /> {t("removePhoto")}
              </Button>
            ) : null}
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground">{t("avatarHint")}</p>
      </SettingsCard>

      {/* A real form, so pressing Enter in a field saves the profile the same
          way the Save button does. */}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
      >
        {/* Two columns from a laptop up, so the three short fields share the
            width instead of each stretching across the whole panel. The card
            itself becomes the grid; below that it keeps stacking as before. */}
        <SettingsCard className="lg:grid lg:grid-cols-2 lg:gap-x-5 lg:gap-y-5 lg:space-y-0">
          <div className="space-y-1.5">
            <Label htmlFor="profile-name" className="text-xs">
              {t("displayName")}
            </Label>
            <Input
              id="profile-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={NAME_MAX}
              placeholder={displayName ?? ""}
              className="h-11 rounded-xl"
            />
            <p className="text-[11px] text-muted-foreground">{t("displayNameHint")}</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-email" className="text-xs">
              {t("email")}
            </Label>
            <Input id="profile-email" value={email} readOnly disabled className="h-11 rounded-xl" />
            <p className="text-[11px] text-muted-foreground">{t("emailHint")}</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="profile-phone" className="text-xs">
              {t("phone")} <span className="text-muted-foreground">({t("optional")})</span>
            </Label>
            <Input
              id="profile-phone"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              inputMode="tel"
              placeholder="+880 1XXX-XXXXXX"
              className="h-11 rounded-xl"
            />
            <p className="text-[11px] text-muted-foreground">{t("phoneHint")}</p>
          </div>
        </SettingsCard>

        {/* A form action, so it is sized to its label on a desktop. Stretched
            to the panel it looked like a banner rather than a button. */}
        <div className="flex items-center gap-2 lg:mt-4">
          <Button
            type="submit"
            variant="emerald"
            className="w-full gap-2 lg:w-auto lg:min-w-40 lg:px-6"
            // The button is disabled only while the save is running or when
            // nothing has changed — never for any other reason.
            disabled={saving || unchanged}
          >
            {saved ? <Check className="size-4" /> : <UserRound className="size-4" />}
            {saving ? t("saving") : saved ? t("saved") : t("save")}
          </Button>
        </div>
      </form>
    </AccountShell>
  );
}
