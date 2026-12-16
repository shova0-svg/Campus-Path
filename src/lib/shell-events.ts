/**
 * Custom event names shared between the shell and the screens that react to
 * them.
 *
 * These live in their own module so the component files only export
 * components, which keeps React Fast Refresh working.
 */

/** Home listens for this to open its admin drawer from any screen. */
export const OPEN_ADMIN_EVENT = "sohoj:open-admin";

/**
 * The AI drawer listens for this to open from the bottom bar.
 *
 * The bottom bar lives in the shell, which wraps every signed-in route, so the
 * drawer cannot be opened by passing state down from a single screen.
 */
export const OPEN_AI_EVENT = "sohoj:open-ai";
