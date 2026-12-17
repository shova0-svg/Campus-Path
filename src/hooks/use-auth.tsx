import { safeGet, safeSet, safeRemove } from "@/lib/storage";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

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

const CACHE_KEY = "sohoj-rasta-auth-cache";

type CachedUser = { id: string; email: string; name: string };

function readCache(): CachedUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = safeGet(CACHE_KEY);
    return raw ? (JSON.parse(raw) as CachedUser) : null;
  } catch {
    return null;
  }
}

function writeCache(user: User): void {
  try {
    const meta = user.user_metadata ?? {};
    const name =
      typeof meta["full_name"] === "string"
        ? meta["full_name"]
        : typeof meta["name"] === "string"
          ? meta["name"]
          : "";
    safeSet(
      CACHE_KEY,
      JSON.stringify({ id: user.id, email: user.email ?? "", name } satisfies CachedUser),
    );
  } catch {
    /* ignore */
  }
}

/** Offline fallback: a local, read-only identity so the app still opens. */
function offlineUser(): User | null {
  const cached = readCache();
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

async function loadDisplayName(user: User): Promise<string> {
  const cached = readCache();
  const fallback = cached?.name || (user.email ?? "").split("@")[0] || "Student";
  if (!navigator.onLine) return fallback;
  try {
    const { data } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", user.id)
      .maybeSingle();
    return data?.display_name || fallback;
  } catch {
    return fallback;
  }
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
      writeCache(next);
      window.setTimeout(() => {
        void loadDisplayName(next).then((name) => active && setDisplayNameState(name));
      }, 0);
    };

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED") return;
      apply(session?.user ?? (navigator.onLine ? null : offlineUser()));
    });

    // getSession() reads local storage — no network needed, so offline boot stays fast.
    void supabase.auth
      .getSession()
      .then(async ({ data: result }) => {
        const sessionUser = result.session?.user ?? null;
        if (sessionUser && navigator.onLine) {
          // A cached session can outlive its JWT; without this, RLS hides the
          // seller profile and the shop page loops on "Create shop".
          const { error } = await supabase.auth.getUser();
          if (error) {
            safeRemove(CACHE_KEY);
            await supabase.auth.signOut();
            apply(null);
            return;
          }
        }
        apply(sessionUser ?? (navigator.onLine ? null : offlineUser()));
      })
      .catch(() => apply(navigator.onLine ? null : offlineUser()));

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const signOut = async () => {
    try {
      await supabase.auth.signOut();
    } finally {
      safeRemove(CACHE_KEY);
    }
  };

  const setDisplayName = useCallback((name: string) => {
    setDisplayNameState(name);
    // The cached name is the offline fallback, so it has to follow.
    const cached = readCache();
    if (!cached) return;
    try {
      safeSet(CACHE_KEY, JSON.stringify({ ...cached, name } satisfies CachedUser));
    } catch {
      /* storage blocked */
    }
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
