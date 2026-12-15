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
 * slower one (a daily badge). The fastest interval in use wins.
 */

type Subscriber = (now: Date) => void;

const subscribers = new Set<Subscriber>();
let timer: ReturnType<typeof setInterval> | null = null;
let midnightTimer: ReturnType<typeof setTimeout> | null = null;
let currentIntervalMs = 60_000;

function notify() {
  const now = new Date();
  subscribers.forEach((fn) => fn(now));
}

function startTimer(intervalMs: number) {
  if (timer) clearInterval(timer);
  currentIntervalMs = intervalMs;
  timer = setInterval(notify, currentIntervalMs);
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
  window.removeEventListener("focus", notify);
  document.removeEventListener("visibilitychange", onVisibility);
}

function scheduleMidnight() {
  if (midnightTimer) clearTimeout(midnightTimer);
  const ms = nextDhakaMidnight(new Date()).getTime() - Date.now();
  midnightTimer = setTimeout(
    () => {
      notify();
      scheduleMidnight();
    },
    Math.max(ms, 1000),
  );
}

function onVisibility() {
  if (document.visibilityState === "visible") notify();
}

/**
 * Subscribe to the shared clock.
 *
 * @param intervalMs desired tick period; the shared timer uses the smallest
 *                   requested value so several consumers can share one timer.
 */
export function useNow(intervalMs = 60_000): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const subscriber: Subscriber = (value) => setNow(value);
    subscribers.add(subscriber);

    if (subscribers.size === 1) {
      startTimer(intervalMs);
      scheduleMidnight();
      window.addEventListener("focus", notify);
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
      }
    };
  }, [intervalMs]);

  return now;
}
