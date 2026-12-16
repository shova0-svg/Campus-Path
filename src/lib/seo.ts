/**
 * Structured data for the landing page (DESIGN.md §12.5).
 *
 * Only verifiable facts are included. There is deliberately **no `offers`
 * block**: the open question OQ-1 ("is Campus Path free for students?") is
 * unanswered, and a price we cannot verify must not be published. The
 * `offers` property is added when that question is settled.
 */

export const SITE_URL = "https://campus-path-chi.vercel.app";

export const SITE_NAME = "Campus Path";

/**
 * Absolute social image URL. Social scrapers (Facebook, X, LinkedIn, WhatsApp)
 * fetch `og:image` outside the page's origin, so a root-relative path such as
 * `/og-image.png` is not reliably resolvable for them.
 */
export const OG_IMAGE_URL = `${SITE_URL}/og-image.png`;

export const OG_IMAGE_WIDTH = 1200;

export const OG_IMAGE_HEIGHT = 630;

export const SITE_DESCRIPTION =
  "Your class routine, room navigation and campus notices in one app. Bangla and English, works offline, built for polytechnic students in Bangladesh.";

export function landingJsonLd(): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE_NAME,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web, Android, iOS",
    description: SITE_DESCRIPTION,
    url: `${SITE_URL}/`,
    image: OG_IMAGE_URL,
    inLanguage: ["bn", "en"],
    featureList: [
      "Class routine with current and next class",
      "Walking directions between campus buildings",
      "Campus map and QR checkpoints",
      "Teacher directory",
      "Class representative updates",
      "Campus Shop",
      "Works offline",
      "Campus AI",
    ],
    // `offers` is intentionally absent. OQ-1 ("is Campus Path free for
    // students?") is unanswered, and the design document forbids publishing
    // a price until it is. Add an Offer block once that question is settled.
  };
}
