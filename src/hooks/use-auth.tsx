import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { logWarn } from "@/lib/app-log";
import { clearPersonalData, readCachedUser, writeCachedUser } from "@/lib/auth-session";
import { clearPersonalCaches } from "@/lib/pwa";

interface AuthState {
  user: User | null;
  displayName: string | null;
  loading: boolean;
  signOut: () => Promise<void>;
  /**
   * Publishes a new display name.
   *
   * The name is read from `profiles` once, when the session is applied. After
   * the profile is saved the new name has to be pushed into the context, or
   * the account header and the Home greeting keep showing the old one until
   * the app is reloaded.
   */
  setDisplayName: (name: string) => void;
}

const AuthContext = createContext<AuthState>({
  user: null,
  displayName: null,
  loading: true,
  signOut: async () => {},
  setDisplayName: () => {},
});

/** Offline fallback: a local, read-only identity so the app still opens. */
function offlineUser(): User | null {
  const cached = readCachedUser();
  if (!cached) return null;
  return {
    id: cached.id,
    email: cached.email,
    app_metadata: {},
    user_metadata: { full_name: cached.name },
    aud: "authenticated",
    created_at: "",
  } as User;
}

/**
 * Whether an auth error means "the network is not there" rather than "this
 * session is no longer valid".
 *
 * Supabase wraps a failed request as `AuthRetryableFetchError`; a rejected
 * refresh token comes back as an `AuthApiError` with a 4xx status. Only the
 * first kind may be ignored. Treating the second as offline would keep a
 * revoked session alive forever.
 */
function isNetworkError(
  error: { name?: string | undefined; status?: number | undefined } | null | undefined,
): boolean {
  if (!error) return false;
  if (error.name === "AuthRetryableFetchError") return true;
  // A bare TypeError means fetch itself failed, which is what a dead
  // connection looks like before Supabase has wrapped it.
  return error.name === "TypeError";
}

async function loadDisplayName(user: User): Promise<string> {
  const cached = readCachedUser();
  const fallback = cached?.name || (user.email ?? "").split("@")[0] || "Student";
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle();
    if (error) return fallback;
    return data?.display_name || fallback;
  } catch {
    return fallback;
  }
}

/** The name to show before any request has answered. */
function cachedDisplayName(user: User): string {
  const cached = readCachedUser();
  return cached?.name || (user.email ?? "").split("@")[0] || "Student";
}

/** Single place that listens to sign-in / sign-out for the whole app. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [displayName, setDisplayNameState] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const apply = (next: User | null) => {
      if (!active) return;
      setUser(next);
      setLoading(false);
      if (!next) {
        setDisplayNameState(null);
        return;
      }
      const meta = next.user_metadata ?? {};
      writeCachedUser({
        id: next.id,
        email: next.email ?? "",
        name:
          typeof meta["full_name"] === "string"
            ? meta["full_name"]
            : typeof meta["name"] === "string"
              ? meta["name"]
              : (readCachedUser()?.name ?? ""),
      });
      // Show the cached name straight away. Offline the `profiles` query below
      // only answers once the request times out, which took about twelve
      // seconds and left the account header reading "Not signed in" to a
      // student who was signed in.
      setDisplayNameState(cachedDisplayName(next));
      window.setTimeout(() => {
        void loadDisplayName(next).then((name) => {
          if (!active) return;
          setDisplayNameState(name);
          // The name has to be written back to the cache as well as to state.
          // Offline, `loadDisplayName` cannot reach `profiles` and falls back
          // to whatever is cached, so a name that was only ever resolved
          // online would be lost on the next offline start and the account
          // header would read "Not signed in" to a signed-in student.
          const cached = readCachedUser();
          if (cached && cached.name !== name) writeCachedUser({ ...cached, name });
        });
      }, 0);
    };

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED") return;
      if (event === "SIGNED_OUT") {
        // A real sign-out. Supabase already removed its own session, so the
        // rest of the device's personal data is cleared here.
        clearPersonalData();
        clearPersonalCaches();
        apply(null);
        return;
      }
      apply(session?.user ?? offlineUser());
    });

    // getSession() reads local storage — no network needed, so offline boot
    // stays fast. It must never be treated as a reason to sign the student out.
    void supabase.auth
      .getSession()
      .then(async ({ data: result }) => {
        const sessionUser = result.session?.user ?? null;
        if (!sessionUser) {
          // No session in storage. An offline device with a cached identity
          // still gets to open; there is nothing to verify and nothing to lose.
          apply(offlineUser());
          return;
        }

        // A cached session can outlive its JWT; without this check, RLS hides
        // the seller profile and the shop page loops on "Create shop". The
        // result is only acted on when the server actually answered.
        const { error } = await supabase.auth.getUser();
        if (error && !isNetworkError(error)) {
          // The server rejected the session, so it really is dead.
          logWarn("session rejected by the server — signing out", {
            name: error.name,
            status: error.status,
          });
          await supabase.auth.signOut();
          apply(null);
          return;
        }
        if (error) {
          // The request never reached the server. The session is kept as it
          // is; it is refreshed when the connection comes back.
          logWarn("could not verify the session — keeping it", { name: error.name });
        }
        apply(sessionUser);
      })
      .catch(() => {
        // Reading storage itself failed. Fall back to whatever identity is
        // cached rather than sending the student to the sign-in screen.
        apply(offlineUser());
      });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // Signing out must work with no network: the local session has to go
      // either way, and the server-side revocation can happen on a later visit.
    } finally {
      clearPersonalData();
      clearPersonalCaches();
      setUser(null);
      setDisplayNameState(null);
    }
  };

  const setDisplayName = useCallback((name: string) => {
    setDisplayNameState(name);
    // The cached name is the offline fallback, so it has to follow.
    const cached = readCachedUser();
    if (!cached) return;
    writeCachedUser({ ...cached, name });
  }, []);

  return (
    <AuthContext.Provider value={{ user, displayName, loading, signOut, setDisplayName }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
