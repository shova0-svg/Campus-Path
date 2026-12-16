import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  BellRing,
  BookOpen,
  Bot,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  Compass,
  Download,
  MapPinned,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserRound,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { SkipToContent } from "@/components/brand/SkipToContent";
import { GoogleLogo } from "@/components/sohoj/GoogleLogo";
import { Button } from "@/components/ui/button";
import { useInstallPrompt } from "@/hooks/use-install-prompt";
import { landingCopy, type LandingLanguage } from "@/lib/landing-copy";
import { cn } from "@/lib/utils";

/**
 * The public landing page (DESIGN.md §12).
 *
 * Every string comes from `src/lib/landing-copy.ts`, which holds the approved
 * copy verbatim. The hero mockup is inline HTML/CSS/SVG rather than an image,
 * so there is no LCP image request and the page stays a single request for
 * the document.
 *
 * The page renders identically on the server and the client: nothing here
 * depends on the viewport, the theme, the clock or the display mode. The
 * install button and the Google sign-in both act after mount.
 */

const FEATURE_ICONS: Record<string, LucideIcon> = {
  routine: CalendarClock,
  journey: Compass,
  map: MapPinned,
  teachers: UserRound,
  cr: BellRing,
  shop: ShoppingBag,
  offline: WifiOff,
  ai: Bot,
};

const STEP_ICONS: LucideIcon[] = [ShieldCheck, BookOpen, Sparkles];

export function LandingPage({ language = "en" }: { language?: LandingLanguage }) {
  const copy = landingCopy(language);
  const { canPrompt, needsManualHint, isInstalled, install } = useInstallPrompt();
  const [faqOpen, setFaqOpen] = useState<string | null>(null);
  const [signedInBusy, setSignedInBusy] = useState(false);

  // Anchor links need the page to exist before they scroll to it.
  useEffect(() => {
    if (location.hash) {
      const el = document.querySelector(location.hash);
      el?.scrollIntoView();
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setSignedInBusy(true);
    try {
      const { signInWithGoogle: google } = await import("@/lib/supabase-auth");
      await google();
    } catch {
      setSignedInBusy(false);
    }
  }, []);

  const showInstall = !isInstalled && (canPrompt || needsManualHint);

  return (
    <div className="min-h-dvh bg-[#081628] text-white">
      {/* First tab stop: lets a keyboard user jump past the header navigation. */}
      <SkipToContent targetId="landing-content" label={copy.nav.skipToContent} />

      {/* Ambient glow. Hidden when the user asks for reduced motion. */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-70 motion-reduce:hidden"
        style={{
          background:
            "radial-gradient(60% 50% at 80% 10%, rgba(20,54,95,.85), transparent 70%), radial-gradient(45% 40% at 10% 90%, rgba(201,150,47,.12), transparent 70%)",
        }}
      />

      <div className="relative mx-auto flex min-h-dvh w-full max-w-7xl flex-col px-5 md:px-8 lg:px-12">
        {/* ---------- sticky header ---------- */}
        <header className="sticky top-0 z-40 border-b border-white/10 bg-[#081628]/85 backdrop-blur-xl">
          <div className="flex h-16 items-center justify-between gap-4 md:h-[4.5rem]">
            <Link
              to="/"
              className="inline-flex shrink-0 items-center gap-2.5"
              style={{ minHeight: "44px" }}
            >
              <Logo variant="icon" size={34} decorative />
              <span className="font-display text-lg leading-none tracking-tight">
                <span className="font-light text-white">Campus </span>
                <span className="font-bold text-[#F0CC76]">Path</span>
              </span>
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 lg:flex">
              {[
                ["#features", copy.nav.features],
                ["#how-it-works", copy.nav.howItWorks],
                ["#for-crs", copy.nav.forCrs],
                ["#faq", copy.nav.faq],
              ].map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  className="rounded-full px-3.5 py-2 text-sm text-white/75 transition-colors hover:bg-white/10 hover:text-white"
                  // The anchor row is hidden below lg, but it still needs
                  // 44px targets if it is ever shown on a phone.
                  style={{ minHeight: "44px" }}
                >
                  {label}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-2">
              {showInstall && (
                <Button
                  variant="glass"
                  onClick={() => void install()}
                  className="hidden h-11 min-h-11 rounded-full px-4 text-sm font-medium sm:inline-flex"
                >
                  <Download className="size-4" />
                  {copy.nav.install}
                </Button>
              )}
              <Button
                onClick={() => void signInWithGoogle()}
                disabled={signedInBusy}
                className="inline-flex h-11 min-h-11 rounded-full border border-[#747775] bg-white px-4 text-sm font-medium text-[#1F1F1F] hover:bg-[#F2F2F2] sm:h-11"
              >
                <GoogleLogo className="size-4" />
                <span className="hidden sm:inline">{copy.nav.googleCta}</span>
                <span className="sm:hidden">Google</span>
              </Button>
            </div>
          </div>
        </header>

        {/* ---------- hero ---------- */}
        <section
          id="landing-content"
          tabIndex={-1}
          className="grid flex-1 items-center gap-10 py-10 lg:grid-cols-[1.05fr_.95fr] lg:gap-16 lg:py-16"
        >
          <div className="max-w-2xl">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.28em] text-[#9FD8E6]">
              <Sparkles className="size-3.5" /> {copy.hero.eyebrow}
            </p>
            <h1 className="font-display mt-5 text-4xl font-semibold leading-[1.08] tracking-tight md:text-6xl">
              {copy.hero.headline}
            </h1>
            <p className="font-display mt-2 text-2xl font-semibold leading-tight tracking-tight text-[#F0CC76] md:text-4xl">
              {copy.hero.headlineBangla}
            </p>
            <p className="mt-5 text-base leading-relaxed text-white/70 md:text-lg">
              {copy.hero.support}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                onClick={() => void signInWithGoogle()}
                disabled={signedInBusy}
                className="h-12 min-h-12 rounded-full border border-[#747775] bg-white px-7 text-sm font-semibold text-[#1F1F1F] hover:bg-[#F2F2F2]"
              >
                <GoogleLogo className="size-4" />
                {copy.hero.primaryCta}
              </Button>
              <Button
                size="lg"
                variant="outline"
                asChild
                className="h-12 rounded-full border-white/20 bg-white/5 px-7 text-sm font-semibold text-white hover:bg-white/10"
              >
                <a href="#how-it-works">{copy.hero.secondaryCta}</a>
              </Button>
            </div>

            <ul className="mt-9 flex flex-wrap gap-x-5 gap-y-2.5">
              {copy.hero.trust.map((t) => (
                <li key={t} className="flex items-center gap-2 text-xs text-white/70 md:text-sm">
                  <CheckCircle2 className="size-4 shrink-0 text-[#F0CC76]" /> {t}
                </li>
              ))}
            </ul>
          </div>

          <HeroMockup />
        </section>

        {/* ---------- problem strip ---------- */}
        <section
          aria-labelledby="problems-heading"
          className="border-y border-white/10 py-8 md:py-10"
        >
          <h2 id="problems-heading" className="sr-only">
            {copy.problems.title}
          </h2>
          <ul className="grid gap-4 md:grid-cols-3 md:gap-8">
            {copy.problems.items.map((item, i) => (
              <li key={item} className="flex gap-3">
                <span className="font-display mt-0.5 text-2xl font-bold text-[#C9962F]/70">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="text-sm leading-relaxed text-white/75 md:text-base">{item}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* ---------- features ---------- */}
        <section
          id="features"
          aria-labelledby="features-heading"
          className="scroll-mt-20 py-10 md:py-14"
        >
          <div className="max-w-2xl">
            <h2
              id="features-heading"
              className="font-display text-2xl font-semibold tracking-tight md:text-3xl"
            >
              {copy.features.title}
            </h2>
            <p className="mt-2 text-sm text-white/60 md:text-base">{copy.features.subtitle}</p>
          </div>
          <ul className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {copy.features.items.map((feature) => {
              const Icon = FEATURE_ICONS[feature.id] ?? Sparkles;
              return (
                <li
                  key={feature.id}
                  className="rounded-2xl border border-white/10 bg-white/5 p-4 transition-colors hover:border-white/20"
                >
                  <Icon className="size-5 text-[#F0CC76]" />
                  <h3 className="mt-3 text-sm font-semibold">{feature.title}</h3>
                  <p className="mt-1 text-[11px] leading-snug text-white/60 md:text-xs">
                    {feature.body}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>

        {/* ---------- how it works ---------- */}
        <section
          id="how-it-works"
          aria-labelledby="how-heading"
          className="scroll-mt-20 border-t border-white/10 py-10 md:py-14"
        >
          <div className="max-w-2xl">
            <h2
              id="how-heading"
              className="font-display text-2xl font-semibold tracking-tight md:text-3xl"
            >
              {copy.howItWorks.title}
            </h2>
            <p className="mt-2 text-sm text-white/60 md:text-base">{copy.howItWorks.subtitle}</p>
          </div>
          <ol className="mt-7 grid gap-4 md:grid-cols-3 md:gap-6">
            {copy.howItWorks.steps.map((step, i) => {
              const Icon = STEP_ICONS[i] ?? Sparkles;
              return (
                <li key={step.id} className="rounded-2xl border border-white/10 bg-white/5 p-5">
                  <span className="flex items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#C9962F]/15 text-[#F0CC76]">
                      <Icon className="size-5" />
                    </span>
                    <span className="font-display text-sm font-bold text-white/60">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                  </span>
                  <h3 className="mt-4 text-base font-semibold">{step.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-white/60 md:text-sm">
                    {step.body}
                  </p>
                </li>
              );
            })}
          </ol>
        </section>

        {/* ---------- for CRs and admins ---------- */}
        <section
          id="for-crs"
          aria-labelledby="cr-heading"
          className="scroll-mt-20 border-t border-white/10 py-10 md:py-14"
        >
          <div className="grid gap-8 lg:grid-cols-[.9fr_1.1fr] lg:items-start lg:gap-14">
            <div>
              <h2
                id="cr-heading"
                className="font-display text-2xl font-semibold tracking-tight md:text-3xl"
              >
                {copy.forCrs.title}
              </h2>
              <p className="mt-2 text-sm text-white/60 md:text-base">{copy.forCrs.subtitle}</p>
              <Button
                variant="outline"
                asChild
                size="lg"
                className="mt-6 h-11 min-h-11 rounded-full border-white/20 bg-white/5 px-6 text-sm font-semibold text-white hover:bg-white/10 sm:h-11"
              >
                <Link to="/auth">{copy.hero.primaryCta}</Link>
              </Button>
            </div>
            <ul className="space-y-3">
              {copy.forCrs.items.map((item) => (
                <li
                  key={item}
                  className="flex gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm leading-relaxed text-white/80 md:text-base"
                >
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-[#F0CC76]" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------- availability (honest statement) ---------- */}
        <section
          aria-labelledby="availability-heading"
          className="rounded-2xl border border-[#C9962F]/25 bg-[#C9962F]/10 p-5 md:p-6"
        >
          <h2
            id="availability-heading"
            className="font-display text-base font-semibold text-[#F6D98A] md:text-lg"
          >
            {copy.availability.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-white/80 md:text-base">
            {copy.availability.body}
          </p>
        </section>

        {/* ---------- FAQ ---------- */}
        <section id="faq" aria-labelledby="faq-heading" className="scroll-mt-20 py-10 md:py-14">
          <div className="max-w-2xl">
            <h2
              id="faq-heading"
              className="font-display text-2xl font-semibold tracking-tight md:text-3xl"
            >
              {copy.faq.title}
            </h2>
            <p className="mt-2 text-sm text-white/60 md:text-base">{copy.faq.subtitle}</p>
          </div>
          <div className="mt-7 grid gap-3 md:grid-cols-2 md:gap-4">
            {copy.faq.items.map((item) => {
              const open = faqOpen === item.id;
              return (
                <div key={item.id} className="rounded-2xl border border-white/10 bg-white/5">
                  <h3>
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={`faq-panel-${item.id}`}
                      id={`faq-button-${item.id}`}
                      onClick={() => setFaqOpen(open ? null : item.id)}
                      className="flex w-full items-center justify-between gap-4 rounded-2xl px-4 py-4 text-left"
                    >
                      <span className="text-sm font-semibold md:text-base">{item.question}</span>
                      <ChevronDown
                        className={cn(
                          "size-4 shrink-0 text-white/50 transition-transform",
                          open && "rotate-180",
                        )}
                      />
                    </button>
                  </h3>
                  <div
                    id={`faq-panel-${item.id}`}
                    role="region"
                    aria-labelledby={`faq-button-${item.id}`}
                    hidden={!open}
                    className="px-4 pb-4"
                  >
                    <p className="text-xs leading-relaxed text-white/65 md:text-sm">
                      {item.answer}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ---------- final CTA ---------- */}
        <section
          aria-labelledby="final-cta-heading"
          className="rounded-3xl border border-white/10 bg-gradient-to-br from-[#0B1F3A] to-[#0d2745] px-6 py-10 text-center md:px-10 md:py-14"
        >
          <h2
            id="final-cta-heading"
            className="font-display text-2xl font-semibold tracking-tight md:text-4xl"
          >
            {copy.finalCta.title}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-white/65 md:text-base">
            {copy.finalCta.body}
          </p>
          <Button
            size="lg"
            onClick={() => void signInWithGoogle()}
            disabled={signedInBusy}
            className="mt-7 h-12 min-h-12 rounded-full border border-[#747775] bg-white px-7 text-sm font-semibold text-[#1F1F1F] hover:bg-[#F2F2F2]"
          >
            <GoogleLogo className="size-4" />
            {copy.finalCta.button}
          </Button>
        </section>

        {/* ---------- footer ---------- */}
        <footer className="mt-10 border-t border-white/10 py-8 md:mt-14 md:py-10">
          <div className="grid gap-8 md:grid-cols-[1.4fr_1fr_1fr] md:gap-10">
            <div>
              <span className="inline-flex items-center gap-2.5">
                <Logo variant="icon" size={30} decorative />
                <span className="font-display text-base leading-none tracking-tight">
                  <span className="font-light text-white">Campus </span>
                  <span className="font-bold text-[#F0CC76]">Path</span>
                </span>
              </span>
              <p className="mt-3 max-w-xs text-xs leading-relaxed text-white/55">
                {copy.footer.tagline}
              </p>
            </div>
            <nav aria-label={copy.footer.productHeading}>
              <h2 className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/60">
                {copy.footer.productHeading}
              </h2>
              <ul className="mt-3 space-y-2">
                {copy.footer.productLinks.map((l) => (
                  <li key={l.href}>
                    <a
                      href={l.href}
                      className="inline-flex min-w-11 items-center justify-center rounded-md text-xs text-white/65 transition-colors hover:text-white md:text-sm"
                      style={{ minHeight: "44px" }}
                    >
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <nav aria-label={copy.footer.legalHeading}>
              <h2 className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/60">
                {copy.footer.legalHeading}
              </h2>
              <ul className="mt-3 space-y-2">
                {copy.footer.legalLinks.map((l) => (
                  <li key={l.href}>
                    <a
                      href={l.href}
                      className="inline-flex min-w-11 items-center justify-center rounded-md text-xs text-white/65 transition-colors hover:text-white md:text-sm"
                      style={{ minHeight: "44px" }}
                    >
                      {l.label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[11px] text-white/60">
            <span>{copy.footer.copyright}</span>
            <span className="font-bangla">{copy.hero.headlineBangla}</span>
          </div>
        </footer>
      </div>
    </div>
  );
}

/**
 * The hero mockup. Inline HTML/CSS/SVG on purpose — an image here would be
 * the LCP element and would need a request plus explicit dimensions.
 */
function HeroMockup() {
  return (
    <div className="relative mx-auto w-full max-w-lg">
      <div
        aria-hidden="true"
        className="absolute -inset-4 rounded-[2.5rem] bg-gradient-to-br from-[#9FD8E6]/10 to-[#C9962F]/10 blur-2xl"
      />
      <div className="relative overflow-hidden rounded-[2rem] border border-white/10 bg-[#0B1F3A] shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Logo variant="icon" size={32} decorative />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#9FD8E6]">
                Rajshahi Polytechnic
              </p>
              <p className="text-sm font-semibold">Next Class Journey</p>
            </div>
          </div>
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
            ROUTE READY
          </span>
        </div>

        <div className="space-y-3 p-5">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/50">Up next</p>
            <p className="mt-2 text-base font-semibold">Physics-I · Room 2302</p>
            <p className="mt-1 text-xs text-white/60">SYED MAHMUDUN NABI KHONDKER</p>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#9FD8E6]">
              <span className="rounded-full bg-white/10 px-2 py-1">Walk 6 min</span>
              <span className="rounded-full bg-white/10 px-2 py-1">Leave 09:24</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              [QrCode, "Scan QR"],
              [BookOpen, "Routine"],
              [BellRing, "Reminders"],
            ].map(([Icon, label]) => {
              const I = Icon as typeof QrCode;
              return (
                <div
                  key={label as string}
                  className="flex flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-white/5 p-3 text-center"
                >
                  <I className="size-4 text-[#F0CC76]" />
                  <span className="text-[10px] font-medium text-white/70">{label as string}</span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 rounded-2xl bg-[#C9962F]/10 p-3 text-xs text-[#F6D98A]">
            <ShieldCheck className="size-4 shrink-0" /> Verified by campus admin · works offline
          </div>
        </div>
      </div>
    </div>
  );
}
