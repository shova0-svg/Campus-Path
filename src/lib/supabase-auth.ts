import { supabase } from "@/integrations/supabase/client";

/**
 * Google sign-in via Lovable Cloud (Supabase Auth). Kept under the old filename
 * so the student UI imports do not need renaming.
 */
export interface GoogleAccount {
  uid: string;
  email: string;
  name: string;
  photo: string;
}

export async function signInWithGoogle(): Promise<GoogleAccount> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${window.location.origin}/student` },
  });
  if (error) throw error;
  if (!data.url) throw new Error("Google redirect URL pawa jay ni");
  window.location.assign(data.url);
  return { uid: "", email: "", name: "", photo: "" };
}
