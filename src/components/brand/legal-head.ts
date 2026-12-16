import { SITE_URL } from "@/lib/seo";

/**
 * The shared head metadata for a public legal page.
 *
 * `path` is the page's own path, so the canonical link and `og:url` point at
 * the page itself rather than at the site root.
 *
 * It lives outside the component file so that module keeps exporting only a
 * component, which is what React Fast Refresh needs.
 */
export function legalHead(title: string, description: string, path: string) {
  const url = `${SITE_URL}${path}`;
  return {
    meta: [
      { title: `${title} — Campus Path` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} — Campus Path` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: url },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "index, follow" },
    ],
    links: [{ rel: "canonical", href: url }],
  };
}
