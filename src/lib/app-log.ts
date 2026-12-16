/**
 * Small diagnostic logger for things that fail silently otherwise.
 *
 * The installed app is the one place where a failure is invisible: there is
 * no devtools, and the failure often happens before React has mounted. These
 * messages go to the browser console with a stable prefix so they can be
 * found in a device console, and the last few are kept in memory so the app
 * can show them to the user.
 *
 * Logging must never throw: a logger that breaks the app is worse than the
 * bug it reports.
 */

const PREFIX = "[campus-path]";
const MAX_KEPT = 50;

type Level = "info" | "warn" | "error";

interface Entry {
  level: Level;
  message: string;
  detail?: unknown;
  at: number;
}

const kept: Entry[] = [];

/** The most recent log entries, newest last. */
export function recentLogs(): Entry[] {
  return kept.slice();
}

function write(level: Level, message: string, detail?: unknown): void {
  const entry: Entry = { level, message, detail, at: Date.now() };
  kept.push(entry);
  if (kept.length > MAX_KEPT) kept.shift();

  try {
    if (level === "error") console.error(PREFIX, message, detail ?? "");
    else if (level === "warn") console.warn(PREFIX, message, detail ?? "");
    else console.info(PREFIX, message, detail ?? "");
  } catch {
    /* a broken console must not break the app */
  }
}

export function logInfo(message: string, detail?: unknown): void {
  write("info", message, detail);
}

export function logWarn(message: string, detail?: unknown): void {
  write("warn", message, detail);
}

export function logError(message: string, detail?: unknown): void {
  write("error", message, detail);
}
