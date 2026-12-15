/**
 * Custom event names shared between the shell and the screens that react to
 * them.
 *
 * These live in their own module so the component files only export
 * components, which keeps React Fast Refresh working.
 */

/** Home listens for this to open its admin drawer from any screen. */
export const OPEN_ADMIN_EVENT = "sohoj:open-admin";
