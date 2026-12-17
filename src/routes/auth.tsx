import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Loader2, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/brand/Logo";
import { SkipToContent } from "@/components/brand/SkipToContent";
import { GoogleLogo } from "@/components/sohoj/GoogleLogo";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useConnectivity } from "@/hooks/use-connectivity";
import { usePreferences } from "@/hooks/use-preferences";
import { landingCopy, type LandingLanguage } from "@/lib/landing-copy";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Campus Path" },
      { name: "description", content: "Sign in or create your Campus Path account." },
      { property: "og:title", content: "Sign in — Campus Path" },
      { property: "og:description", content: "Sign in or create your Campus Path account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      // An auth screen is not a page worth indexing.
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

const googleButton =
  "inline-flex h-11 min-h-11 w-full items-center justify-center gap-2.5 rounded-full border border-[#747775] bg-[#FFFFFF] px-3 text-sm font-medium leading-5 text-[#1F1F1F] transition-colors hover:bg-[#F2F2F2] disabled:opacity-60";

/**
 * The sign-in screen (DESIGN.md §11.11).
 *
 * Desktop is a split layout: a navy brand panel on the left with the tagline
 * and the product mockup, and the form on the right, vertically centred and
 * capped at 400px. Phone stacks the brand block above the form card.
 *
 * The language switch sits in the top-right corner of the form panel.
 */
function AuthPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const { language, setLanguage } = usePreferences();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const copy = landingCopy(language as LandingLanguage);

  useEffect(() => {
    if (!loading && user) {
      const next = new URLSearchParams(window.location.search).get("next");
      const allowed = next === "/cr" || next === "/updates" ? next : "/";
      void navigate({ to: allowed as "/", replace: true });
    }
  }, [loading, user, navigate]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const mail = email.trim();
    if (!mail.includes("@")) {
      toast.error("Enter a valid email");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signup") {
        if (!name.trim()) {
          toast.error("Enter your name");
          return;
        }
        if (password.length < 6) {
          toast.error("Password must be at least 6 characters");
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email: mail,
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: { display_name: name.trim() },
          },
        });
        if (error) throw error;
        if (!data.session) setSentTo(mail);
      } else if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
        if (error) throw error;
        toast.success("Signed in");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(mail, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setSentTo(mail);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    const { signInWithGoogle: google } = await import("@/lib/supabase-auth");
    await google();
  }

  // Signing in is the one thing that can never work offline: it is a request to
  // the server to create a session. Saying so is better than a button that
  // appears to do nothing.
  const { online } = useConnectivity();

  const heading =
    mode === "signup" ? "Create account" : mode === "forgot" ? "Reset password" : "Welcome back";
  const subheading =
    mode === "signup"
      ? "নতুন অ্যাকাউন্ট খুলুন"
      : mode === "forgot"
        ? "পাসওয়ার্ড ভুলে গেছেন?"
        : "আপনার অ্যাকাউন্টে প্রবেশ করুন";

  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[45%_55%]">
      {/* First tab stop: lets a keyboard user jump past the brand panel. */}
      <SkipToContent targetId="auth-content" label={copy.nav.skipToContent} />

      {/* ---------- brand panel ---------- */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[#081628] px-6 py-7 text-white lg:px-10 lg:py-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-80 motion-reduce:hidden"
          style={{
            background:
              "radial-gradient(70% 45% at 85% 5%, rgba(20,54,95,.9), transparent 70%), radial-gradient(50% 40% at 5% 95%, rgba(201,150,47,.14), transparent 70%)",
          }}
        />
        <div className="relative">
          <Link to="/" className="inline-flex items-center gap-2.5" style={{ minHeight: "44px" }}>
            <Logo variant="icon" size={32} decorative />
            <span className="font-display text-lg leading-none tracking-tight">
              <span className="font-light text-white">Campus </span>
              <span className="font-bold text-[#F0CC76]">Path</span>
            </span>
          </Link>
        </div>

        <div className="relative mt-10 hidden lg:mt-0 lg:block">
          {/* The brand panel is hidden below `lg`, so it cannot carry the page
              heading — the form heading is the page h1. This keeps the visual
              weight of the brand headline without a second h1. */}
          <p className="font-display text-4xl font-semibold leading-[1.08] tracking-tight xl:text-5xl">
            {copy.hero.headline}
          </p>
          <p className="font-display mt-2 text-2xl font-semibold leading-tight text-[#F0CC76]">
            {copy.hero.headlineBangla}
          </p>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-white/65">{copy.hero.support}</p>

          {/* Product mockup — inline HTML/CSS, so it costs no request. */}
          <div className="mt-8 max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-[#0B1F3A]">
            <div className="border-b border-white/10 px-4 py-3">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9FD8E6]">
                Next Class Journey
              </p>
              <p className="mt-1 text-sm font-semibold">Physics-I · Room 2302</p>
            </div>
            <div className="flex flex-wrap gap-2 p-4 text-[11px] text-[#9FD8E6]">
              <span className="rounded-full bg-white/10 px-2.5 py-1">Walk 6 min</span>
              <span className="rounded-full bg-white/10 px-2.5 py-1">Leave 09:24</span>
              <span className="rounded-full bg-white/10 px-2.5 py-1">Works offline</span>
            </div>
          </div>
        </div>

        <p className="relative mt-8 text-[11px] text-white/40 lg:mt-0">{copy.footer.copyright}</p>
      </aside>

      {/* ---------- form panel ---------- */}
      <main id="auth-content" tabIndex={-1} className="relative flex flex-col">
        {/* Language switch, top-right of the form panel. */}
        <div className="flex justify-end px-5 pt-5 lg:px-8 lg:pt-6">
          <button
            type="button"
            onClick={() => setLanguage(language === "en" ? "bn" : "en")}
            className="inline-flex h-11 min-h-11 min-w-24 items-center justify-center gap-2 rounded-full border border-border px-4 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            // The accessible name must contain the visible text, or the label
            // reads as a mismatch to a screen reader.
            aria-label={
              language === "en" ? "Switch language to বাংলা" : "Switch language to English"
            }
          >
            {language === "en" ? "বাংলা" : "English"}
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 pb-12 pt-8 lg:px-8 lg:pb-16 lg:pt-4">
          <div className="w-full max-w-[400px]">
            {/* On phone the brand block sits above the form. */}
            <div className="mb-6 text-center lg:hidden">
              <Link
                to="/"
                className="inline-flex flex-col items-center gap-3"
                style={{ minHeight: "44px" }}
              >
                <Logo size={64} decorative />
                <span className="font-display text-lg leading-none tracking-tight">
                  <span className="font-light text-foreground">Campus </span>
                  <span className="font-bold text-[#C9962F]">Path</span>
                </span>
              </Link>
            </div>

            <div className="rounded-3xl bg-card p-5 shadow-[var(--shadow-card)] lg:shadow-none lg:p-0">
              <div className="mb-5 text-center lg:text-left">
                <h1 className="text-xl font-bold leading-tight">{heading}</h1>
                <p className="font-bangla mt-1 text-sm text-muted-foreground">{subheading}</p>
              </div>

              {sentTo ? (
                <div className="space-y-3 text-center">
                  <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary">
                    <MailCheck className="size-7" />
                  </span>
                  <h3 className="text-lg font-semibold">Check your email</h3>
                  <p className="text-sm text-muted-foreground">
                    We sent a link to{" "}
                    <span className="break-all font-medium text-foreground">{sentTo}</span>.
                    {mode === "forgot"
                      ? " Open it to set a new password."
                      : " Open it to confirm your account."}
                  </p>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setSentTo(null);
                      setMode("signin");
                    }}
                  >
                    Back to sign in
                  </Button>
                </div>
              ) : (
                <>
                  {mode !== "forgot" && (
                    <div
                      className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1"
                      role="tablist"
                    >
                      {(["signin", "signup"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          role="tab"
                          aria-selected={mode === m}
                          onClick={() => setMode(m)}
                          className={cn(
                            "inline-flex items-center justify-center rounded-full text-sm font-medium transition-colors",
                            "h-11 min-h-11",
                            mode === m
                              ? "bg-primary text-primary-foreground shadow-sm"
                              : "text-muted-foreground",
                          )}
                        >
                          {m === "signin" ? "Sign in" : "Sign up"}
                        </button>
                      ))}
                    </div>
                  )}

                  {mode !== "forgot" && (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        className={googleButton}
                        onClick={() => void signInWithGoogle()}
                        disabled={!online}
                      >
                        <GoogleLogo /> Continue with Google
                      </button>
                      <div className="flex items-center gap-3 pt-1 text-xs text-muted-foreground">
                        <span className="h-px flex-1 bg-border" /> or with email{" "}
                        <span className="h-px flex-1 bg-border" />
                      </div>
                    </div>
                  )}

                  {!online && (
                    <p
                      role="status"
                      className="rounded-2xl border border-border bg-muted px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground"
                    >
                      <strong className="font-semibold text-foreground">
                        Internet needed to sign in the first time.
                      </strong>{" "}
                      Once you are signed in, Campus Path opens and works without it.
                      <span className="mt-1 block font-bangla">
                        প্রথমবার সাইন ইন করতে ইন্টারনেট লাগবে। একবার সাইন ইন করলে এরপর ইন্টারনেট ছাড়াই
                        ব্যবহার করতে পারবেন।
                      </span>
                    </p>
                  )}

                  <form onSubmit={submit} className="space-y-3.5">
                    {mode === "signup" && (
                      <div className="space-y-1.5">
                        <Label htmlFor="auth-name">Your name</Label>
                        <Input
                          id="auth-name"
                          autoComplete="name"
                          placeholder="Rahim Uddin"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="h-12 min-h-12 rounded-xl sm:h-12"
                        />
                      </div>
                    )}
                    <div className="space-y-1.5">
                      <Label htmlFor="auth-email">Email</Label>
                      <Input
                        id="auth-email"
                        type="email"
                        autoComplete="email"
                        placeholder="you@gmail.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="h-12 min-h-12 rounded-xl sm:h-12"
                      />
                    </div>
                    {mode !== "forgot" && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="auth-password">Password</Label>
                          {mode === "signin" && (
                            <button
                              type="button"
                              className="inline-flex items-center text-xs font-medium text-primary"
                              style={{ minHeight: "44px" }}
                              onClick={() => setMode("forgot")}
                            >
                              Forgot password?
                            </button>
                          )}
                        </div>
                        <Input
                          id="auth-password"
                          type="password"
                          autoComplete={mode === "signup" ? "new-password" : "current-password"}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="h-12 min-h-12 rounded-xl sm:h-12"
                        />
                      </div>
                    )}
                    <Button
                      type="submit"
                      size="lg"
                      className="h-12 min-h-12 w-full rounded-full"
                      disabled={busy}
                    >
                      {busy && <Loader2 className="animate-spin" />}
                      {mode === "signup"
                        ? "Create account"
                        : mode === "forgot"
                          ? "Send reset link"
                          : "Sign in"}
                    </Button>
                    {mode === "forgot" && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="w-full"
                        onClick={() => setMode("signin")}
                      >
                        Back to sign in
                      </Button>
                    )}
                  </form>
                </>
              )}
            </div>

            <Link
              to="/"
              className="mt-6 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground lg:hidden"
              style={{ minHeight: "44px" }}
            >
              <ArrowLeft className="size-4" /> Back to home
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
