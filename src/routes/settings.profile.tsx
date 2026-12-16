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

function EditProfilePage() {
  const { user, displayName } = useAuth();
  const { t } = usePreferences();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [avatarPath, setAvatarPath] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);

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
    if (user) await saveAccountProfile(user.id, { avatarPath: result.path }).catch(() => {});
    toast.success(t("photoSaved"));
  }

  async function handleRemovePhoto() {
    if (!user) return;
    await deleteAvatar(avatarPath);
    setAvatarPath("");
    await saveAccountProfile(user.id, { avatarPath: "" }).catch(() => {});
    toast.success(t("photoRemoved"));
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
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
      toast.success(t("profileSaved"));
    } catch {
      toast.error("Could not save profile");
    } finally {
      setSaving(false);
    }
  }

  const email = user?.email ?? "";
  const avatarSrc = avatarUrl(avatarPath);

  return (
    <AccountShell title={t("editProfileTitle")}>
      <SettingsCard>
        <div className="flex items-center gap-4">
          <Avatar className="size-20 shrink-0 border border-border">
            {avatarSrc ? <AvatarImage src={avatarSrc} alt="" /> : null}
            <AvatarFallback className="bg-primary-soft text-lg font-semibold text-primary">
              {initials(name || displayName || "", email)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 space-y-2">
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
              className="w-full gap-2"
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
                className="w-full gap-2 text-destructive hover:text-destructive"
                onClick={() => void handleRemovePhoto()}
              >
                <Trash2 className="size-4" /> {t("removePhoto")}
              </Button>
            ) : null}
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground">{t("avatarHint")}</p>
      </SettingsCard>

      <SettingsCard>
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

      <div className="flex items-center gap-2">
        <Button
          variant="emerald"
          className="w-full gap-2"
          onClick={() => void handleSave()}
          disabled={saving}
        >
          {saved ? <Check className="size-4" /> : <UserRound className="size-4" />}
          {saving ? t("saving") : saved ? t("saved") : t("save")}
        </Button>
      </div>
    </AccountShell>
  );
}
