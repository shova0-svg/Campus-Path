import { supabase } from "@/integrations/supabase/client";
import { logError, logInfo } from "@/lib/app-log";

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

/**
 * Where Google sends the user after they approve the app.
 *
 * `/setup` asks a new user for their polytechnic, department, semester and
 * shift before the account is finished. Landing on `/student` instead would
 * show the account page with a half-made profile, which is what the old
 * flow did.
 */
export const GOOGLE_REDIRECT_PATH = "/setup";

/**
 * Starts the Google sign-in flow.
 *
 * The browser is sent to Google and comes back to `/setup`, where Supabase
 * picks up the session from the URL fragment.
 */
export async function signInWithGoogle(): Promise<GoogleAccount> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}${GOOGLE_REDIRECT_PATH}`,
      // Ask for the name and the picture so the setup form can prefill them.
      queryParams: { access_type: "offline", prompt: "select_account" },
    },
  });
  if (error) {
    logError("google sign-in failed", error);
    throw error;
  }
  if (!data.url) {
    logError("google sign-in produced no redirect URL");
    throw new Error("Google redirect URL pawa jay ni");
  }
  logInfo("google sign-in started", { redirectTo: GOOGLE_REDIRECT_PATH });
  window.location.assign(data.url);
  return { uid: "", email: "", name: "", photo: "" };
}
