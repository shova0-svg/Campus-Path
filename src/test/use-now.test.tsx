import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useNow } from "@/hooks/use-now";

/**
 * The shared clock must run ONE interval for the whole app, not one per
 * component, and it must not leave a timer behind when the last consumer
 * unmounts.
 */

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-29T03:50:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("shared clock", () => {
  it("shares one interval between several consumers", () => {
    const setIntervalSpy = vi.spyOn(globalThis, "setInterval");
    const a = renderHook(() => useNow(1000));
    const b = renderHook(() => useNow(1000));
    const c = renderHook(() => useNow(30_000));

    const intervals = setIntervalSpy.mock.calls.filter(([, ms]) => ms === 1000);
    // The first consumer starts the timer; the others just subscribe.
    expect(intervals.length).toBeLessThanOrEqual(1);

    a.unmount();
    b.unmount();
    c.unmount();
    setIntervalSpy.mockRestore();
  });

  it("stops the timer when the last consumer unmounts", () => {
    const clearIntervalSpy = vi.spyOn(globalThis, "clearInterval");
    const a = renderHook(() => useNow(1000));
    const b = renderHook(() => useNow(1000));

    a.unmount();
    expect(clearIntervalSpy).not.toHaveBeenCalled();

    b.unmount();
    expect(clearIntervalSpy).toHaveBeenCalled();
    clearIntervalSpy.mockRestore();
  });

  it("advances the clock on every tick instead of counting down", () => {
    const { result } = renderHook(() => useNow(1000));
    const first = result.current.getTime();

    act(() => {
      vi.setSystemTime(new Date("2026-11-29T04:00:00Z"));
      vi.advanceTimersByTime(1000);
    });

    // The new value comes from Date.now(), so it jumped the full ten minutes.
    expect(result.current.getTime()).toBeGreaterThan(first + 9 * 60_000);
  });

  it("refreshes immediately when the window regains focus", () => {
    const { result } = renderHook(() => useNow(1000));
    const first = result.current.getTime();

    act(() => {
      vi.setSystemTime(new Date("2026-11-29T04:00:00Z"));
      window.dispatchEvent(new Event("focus"));
    });

    expect(result.current.getTime()).toBeGreaterThan(first + 9 * 60_000);
  });
});
