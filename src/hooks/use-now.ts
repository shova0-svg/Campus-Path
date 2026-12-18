import { useEffect, useState } from "react";
import { nextDhakaMidnight } from "@/lib/dhaka-clock";

/**
 * A shared clock that ticks so time-based UI can re-render without a reload.
 *
 * - one interval for the whole app (not one per component)
 * - re-reads `Date.now()` on every tick, never a decremented counter, so it
 *   cannot drift when the tab was hidden
 * - refreshes immediately on window focus / visibility change
 * - fires exactly at the next Dhaka midnight, so day-based views roll over
 *
 * `intervalMs` lets a caller ask for a faster tick (a live countdown) or a
 * slower one (a daily badge). The fastest interval in use sets the timer, but
 * each subscriber is only notified at its OWN interval: a 1s countdown must
 * not drag a 60s "is this update still active" check into re-rendering every
 * second. Without that, one live countdown re-rendered the whole page once a
 * second and threw the result away — 25ms of script per second for no DOM
 * change at all.
 */

interface Subscriber {
  fn: (now: Date) => void;
  /** The tick period this subscriber asked for. */
  intervalMs: number;
  /** When it was last notified, so it is not called more often than that. */
  lastAt: number;
}

const subscribers = new Set<Subscriber>();
let timer: ReturnType<typeof setInterval> | null = null;
let midnightTimer: ReturnType<typeof setTimeout> | null = null;
let currentIntervalMs = 60_000;

/**
 * Tell every subscriber the time — or only the ones whose interval has
 * elapsed, unless this is an explicit refresh (focus, visibility, midnight),
 * which must reach everyone at once.
 */
function notify(force = false) {
  const now = new Date();
  const at = now.getTime();
  subscribers.forEach((subscriber) => {
    if (!force && at - subscriber.lastAt < subscriber.intervalMs) return;
    subscriber.lastAt = at;
    subscriber.fn(now);
  });
}

const onFocus = () => notify(true);

function onVisibility() {
  if (document.visibilityState === "visible") notify(true);
}

function startTimer(intervalMs: number) {
  if (timer) clearInterval(timer);
  currentIntervalMs = intervalMs;
  timer = setInterval(() => notify(), currentIntervalMs);
}

function stopTimer() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  if (midnightTimer) {
    clearTimeout(midnightTimer);
    midnightTimer = null;
  }
  window.removeEventListener("focus", onFocus);
  document.removeEventListener("visibilitychange", onVisibility);
}

function scheduleMidnight() {
  if (midnightTimer) clearTimeout(midnightTimer);
  const ms = nextDhakaMidnight(new Date()).getTime() - Date.now();
  midnightTimer = setTimeout(
    () => {
      // The day has rolled over, so every consumer must hear about it now.
      notify(true);
      scheduleMidnight();
    },
    Math.max(ms, 1000),
  );
}

/** The fastest interval any subscriber is waiting on. */
function fastestInterval(): number {
  let fastest = Infinity;
  subscribers.forEach((s) => {
    if (s.intervalMs < fastest) fastest = s.intervalMs;
  });
  return Number.isFinite(fastest) ? fastest : 60_000;
}

/**
 * Subscribe to the shared clock.
 *
 * @param intervalMs desired tick period; the shared timer runs at the smallest
 *                   requested value, and this subscriber is notified at its own.
 */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    // `useState` already read the clock, so the first tick does not need to
    // hand out the same instant again.
    const subscriber: Subscriber = { fn: setNow, intervalMs, lastAt: Date.now() };
    subscribers.add(subscriber);

    if (subscribers.size === 1) {
      startTimer(intervalMs);
      scheduleMidnight();
      window.addEventListener("focus", onFocus);
      document.addEventListener("visibilitychange", onVisibility);
    } else if (intervalMs < currentIntervalMs) {
      // A consumer needs a faster tick: restart the one shared interval.
      startTimer(intervalMs);
    }

    return () => {
      subscribers.delete(subscriber);
      if (subscribers.size === 0) {
        stopTimer();
        currentIntervalMs = 60_000;
        return;
      }
      // The fastest consumer may have left. Slow the timer back down to the
      // fastest one that is still listening, so a closed countdown does not
      // leave the app ticking every second for nothing.
      const fastest = fastestInterval();
      if (fastest > currentIntervalMs) startTimer(fastest);
    };
  }, [intervalMs]);

  return now;
}
