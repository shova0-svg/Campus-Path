import { createFileRoute } from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { SkipToContent } from "@/components/brand/SkipToContent";
import { Logo } from "@/components/brand/Logo";

/**
 * The shared shell for the public legal pages (privacy, terms).
 *
 * These pages are reachable without an account, so they cannot use the
 * signed-in AccountShell. They follow the public page rules instead: one
 * `<main>`, one `<h1>`, a skip link as the first tab stop and a focusable
 * skip target.
 */
export function LegalPage({
  title,
  updated,
  intro,
  sections,
}: {
  title: string;
  updated: string;
  intro: string;
  sections: { heading: string; body: string[] }[];
}) {
  return (
    <div className="min-h-dvh bg-background">
      <SkipToContent targetId="legal-content" label="Skip to content" />

      <main id="legal-content" tabIndex={-1} className="mx-auto w-full max-w-2xl px-5 pb-16 pt-8">
        <header className="flex items-center gap-3">
          <Logo variant="icon" size={36} />
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Campus Path</p>
            <h1 className="font-display text-2xl font-bold tracking-tight">{title}</h1>
          </div>
        </header>

        <p className="mt-2 text-xs text-muted-foreground">Last updated: {updated}</p>

        <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{intro}</p>

        <div className="mt-8 space-y-7">
          {sections.map((section) => (
            <section key={section.heading}>
              <h2 className="text-base font-semibold tracking-tight">{section.heading}</h2>
              <div className="mt-2 space-y-3">
                {section.body.map((paragraph) => (
                  <p key={paragraph} className="text-sm leading-relaxed text-muted-foreground">
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-10 border-t border-border pt-6">
          <Link
            to="/"
            className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            <ArrowLeft className="size-4" /> Back to Campus Path
          </Link>
        </div>
      </main>
    </div>
  );
}
