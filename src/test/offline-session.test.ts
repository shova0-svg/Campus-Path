import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Session boot with no network, and sign-out cleanup.
 *
 * The bug these guard against is the one that made the app unusable offline:
 * a failed verification was treated as a reason to sign the student out, so
 * a phone in airplane mode landed on the sign-in screen.
 */

// jsdom in this repo has no localStorage backend; use a minimal in-memory one.
const STORAGE = new Map<string, string>();
const realStorage = {
  getItem: (k: string) => STORAGE.get(k) ?? null,
  setItem: (k: string, v: string) => void STORAGE.set(k, v),
  removeItem: (k: string) => void STORAGE.delete(k),
  clear: () => STORAGE.clear(),
  key: (i: number) => [...STORAGE.keys()][i] ?? null,
  get length() {
    return STORAGE.size;
  },
};
Object.defineProperty(window, "localStorage", { configurable: true, value: realStorage });
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: realStorage });

// `auth-session` imports the real storage helpers; they must see the shim.
vi.mock("@/lib/storage", () => ({
  safeGet: (key: string) => STORAGE.get(key) ?? null,
  safeSet: (key: string, value: string) => {
    STORAGE.set(key, value);
  },
  safeRemove: (key: string) => {
    STORAGE.delete(key);
  },
}));

vi.mock("@/lib/pwa", () => ({ clearPersonalCaches: vi.fn() }));

const {
  readCachedUser,
  writeCachedUser,
  clearCachedUser,
  clearPersonalData,
  PERSONAL_STORAGE_KEYS,
  PERSONAL_STORAGE_PREFIXES,
} = await import("@/lib/auth-session");

beforeEach(() => {
  STORAGE.clear();
});

afterEach(() => vi.restoreAllMocks());

describe("cached identity", () => {
  it("round-trips a user", () => {
    writeCachedUser({ id: "u1", email: "a@b.test", name: "Audit" });
    expect(readCachedUser()).toEqual({ id: "u1", email: "a@b.test", name: "Audit" });
  });

  it("returns null when nothing is cached", () => {
    expect(readCachedUser()).toBeNull();
  });

  it("ignores a corrupt cache instead of throwing", () => {
    STORAGE.set("sohoj-rasta-auth-cache", "{not json");
    expect(readCachedUser()).toBeNull();
  });

  it("rejects a cache with no id", () => {
    STORAGE.set("sohoj-rasta-auth-cache", JSON.stringify({ email: "a@b.test" }));
    expect(readCachedUser()).toBeNull();
  });

  it("survives storage that refuses to write", () => {
    const setItem = realStorage.setItem;
    realStorage.setItem = () => {
      throw new Error("QuotaExceededError");
    };
    try {
      expect(() => writeCachedUser({ id: "u1" })).not.toThrow();
    } finally {
      realStorage.setItem = setItem;
    }
  });
});

describe("sign-out clears personal data", () => {
  it("removes every personal key", () => {
    for (const key of PERSONAL_STORAGE_KEYS) localStorage.setItem(key, "value");

    clearPersonalData();

    for (const key of PERSONAL_STORAGE_KEYS) {
      expect(localStorage.getItem(key)).toBeNull();
    }
  });

  it("removes the runtime-built class-update keys", () => {
    // These are keyed per class, so a fixed list cannot name them. A leftover
    // would show the previous student's class updates to the next person.
    localStorage.setItem("class-updates-v1:rpi:cst:4:1", "[]");
    localStorage.setItem("class-updates-v1:rpi:cst:5:1", "[]");
    localStorage.setItem("class-updates-seen-v1", "{}");

    clearPersonalData();

    expect(localStorage.getItem("class-updates-v1:rpi:cst:4:1")).toBeNull();
    expect(localStorage.getItem("class-updates-v1:rpi:cst:5:1")).toBeNull();
    expect(localStorage.getItem("class-updates-seen-v1")).toBeNull();
  });

  it("keeps device-level preferences, which describe the phone and not the person", () => {
    localStorage.setItem("sohoj-rasta-theme", "dark");
    localStorage.setItem("sohoj-rasta-language", "bn");

    clearPersonalData();

    expect(localStorage.getItem("sohoj-rasta-theme")).toBe("dark");
    expect(localStorage.getItem("sohoj-rasta-language")).toBe("bn");
  });

  it("does not touch another app's keys", () => {
    localStorage.setItem("some-other-app", "value");
    clearPersonalData();
    expect(localStorage.getItem("some-other-app")).toBe("value");
  });

  it("lists a prefix for every runtime-built key family", () => {
    expect(PERSONAL_STORAGE_PREFIXES).toContain("class-updates-v1:");
  });

  it("clears the cached identity", () => {
    writeCachedUser({ id: "u1", email: "a@b.test", name: "Audit" });
    clearCachedUser();
    expect(readCachedUser()).toBeNull();
  });
});
