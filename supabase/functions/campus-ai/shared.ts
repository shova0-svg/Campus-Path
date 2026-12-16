export const ROUTE_WHITELIST = [
  "/",
  "/student",
  "/updates",
  "/cr",
  "/right-now",
  "/teachers",
  "/shop",
  "/shop/my",
  "/shop/requests",
  "/shop/wishlist",
  "/shop/inbox",
  "/settings",
];

/**
 * Whether a routine entry's `day` names the given weekday.
 *
 * Routine rows come from two places that disagree on spelling: the `routines` table stores
 * full names ("Monday") while the code-seeded fallback stores the short form ("Mon").
 * Comparing full names only silently dropped every seeded block, so the comparison is
 * prefix-based — "Mon" and "Monday" both match Monday, and nothing else does.
 */
export function isSameDay(entryDay: unknown, weekdayEn: string): boolean {
  const a = String(entryDay ?? "")
    .slice(0, 3)
    .toLowerCase();
  const b = weekdayEn.slice(0, 3).toLowerCase();
  return a !== "" && a === b;
}

/** Only allow app routes or a product link — never an arbitrary URL. */
export function safeDeepLink(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const link = value.trim();
  if (ROUTE_WHITELIST.includes(link)) return link;
  if (/^\/shop\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(link))
    return link;
  return undefined;
}
