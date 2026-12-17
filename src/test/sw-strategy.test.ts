import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

/**
 * Runs the real `public/sw.js` in a sandbox with a fake Cache Storage, so the
 * strategy decisions are tested against the shipped file and not a copy of it.
 */

/** Normalises a cache key the way a real Cache Storage does: to an absolute URL. */
function keyOf(request: Request | string): string {
  const raw = typeof request === "string" ? request : request.url;
  return new URL(raw, ORIGIN).href;
}

class FakeCache {
  entries = new Map<string, Response>();

  async put(request: Request | string, res: Response) {
    this.entries.set(keyOf(request), res);
  }

  async match(request: Request | string, options?: { ignoreSearch?: boolean }) {
    const raw = keyOf(request);
    const hit = this.entries.get(raw);
    if (hit) return hit.clone();
    if (options?.ignoreSearch) {
      const bare = raw.split("?")[0];
      for (const [key, value] of this.entries) {
        if (key.split("?")[0] === bare) return value.clone();
      }
    }
    return undefined;
  }

  async keys() {
    return [...this.entries.keys()].map((url) => new Request(url));
  }

  async delete(request: Request | string) {
    return this.entries.delete(keyOf(request));
  }
}

type Listener = (event: unknown) => void;

class Harness {
  caches = new Map<string, FakeCache>();
  fetchMock = vi.fn();
  waitUntils: Promise<unknown>[] = [];
  private listeners: Record<string, Listener[]> = {};

  constructor(private readonly source = SW_SOURCE) {}

  /** Builds a fresh sandbox and registers the worker's listeners. */
  boot(): void {
    this.listeners = {};
    const self: Record<string, unknown> = {
      location: { origin: ORIGIN },
      caches: {
        open: async (name: string) => {
          if (!this.caches.has(name)) this.caches.set(name, new FakeCache());
          return this.caches.get(name)!;
        },
        keys: async () => [...this.caches.keys()],
        delete: async (name: string) => this.caches.delete(name),
        match: async (request: Request | string) => {
          for (const cache of this.caches.values()) {
            const hit = await cache.match(request);
            if (hit) return hit;
          }
          return undefined;
        },
      },
      fetch: this.fetchMock,
      skipWaiting: vi.fn(),
      clients: { claim: vi.fn(async () => {}), matchAll: vi.fn(async () => []) },
      registration: { showNotification: vi.fn() },
      addEventListener: (type: string, fn: Listener) => {
        (this.listeners[type] ||= []).push(fn);
      },
    };

    const ctx = vm.createContext({
      ...self,
      Response,
      Request,
      URL,
      Date,
      Promise,
      setTimeout,
      clearTimeout,
      AbortController,
      console,
      fetch: this.fetchMock,
    });
    ctx["self"] = ctx;
    ctx["globalThis"] = ctx;
    vm.runInContext(this.source, ctx);
  }

  fire(type: string, event: Record<string, unknown>) {
    for (const fn of this.listeners[type] ?? []) fn(event);
  }

  /** Resolves whatever the worker passed to fetch into an absolute URL. */
  private resolve(input: Request | string): URL {
    const raw = typeof input === "string" ? input : input.url;
    // The worker fetches precache entries as relative paths, exactly as a real
    // service worker does, so they have to be resolved against the origin.
    return new URL(raw, ORIGIN);
  }

  /**
   * Runs the install handler and waits for it.
   *
   * `setUpFetch` is off by default so a test can install its own behaviour
   * (a missing manifest, a 404 asset) without it being overwritten here.
   */
  async install(manifest: unknown, setUpFetch = true): Promise<void> {
    if (setUpFetch) {
      this.fetchMock.mockImplementation(async (input: Request | string) => {
        const url = this.resolve(input);
        if (url.pathname === "/precache-manifest.json") {
          return basicResponse(JSON.stringify(manifest));
        }
        return basicResponse(`body of ${url.pathname}`);
      });
    }

    let done: Promise<unknown> | null = null;
    this.fire("install", { waitUntil: (p: Promise<unknown>) => (done = p) });
    if (done) await done;
  }

  async activate(): Promise<void> {
    let done: Promise<unknown> | null = null;
    this.fire("activate", { waitUntil: (p: Promise<unknown>) => (done = p) });
    if (done) await done;
  }

  /** Dispatches a fetch event and returns what the worker answered. */
  async dispatch(request: Request): Promise<Response> {
    let result: Promise<Response> | Response | null = null;
    this.fire("fetch", {
      request,
      respondWith: (r: Promise<Response> | Response) => {
        result = r;
      },
      waitUntil: (p: Promise<unknown>) => {
        this.waitUntils.push(p);
      },
    });
    // No respondWith means the worker declined; the browser fetches directly.
    if (result === null) return this.fetchMock(request);
    return await result;
  }

  get precacheName(): string {
    return [...this.caches.keys()].find((k) => k.startsWith("campus-path-v28-")) ?? "";
  }

  async settle(): Promise<void> {
    await Promise.all(this.waitUntils);
    this.waitUntils = [];
  }
}

const ORIGIN = "http://localhost:3000";

/**
 * A response shaped like a real same-origin fetch.
 *
 * A `new Response()` in Node reports `type: "default"`, while a service worker
 * sees `type: "basic"` for anything from its own origin. The worker refuses to
 * cache anything that is not `basic`, so a naive mock would look like every
 * precache entry was rejected.
 */
function basicResponse(body: string, status = 200): Response {
  const res = new Response(body, { status });
  Object.defineProperty(res, "type", { value: "basic" });
  return res;
}

/** A response shaped like a real cross-origin fetch. */
function corsResponse(body: string, status = 200): Response {
  const res = new Response(body, { status });
  Object.defineProperty(res, "type", { value: "cors" });
  return res;
}
const SW_SOURCE = fs.readFileSync(path.resolve(process.cwd(), "public", "sw.js"), "utf8");

const MANIFEST = {
  version: "testver12345",
  shell: "/__shell",
  shellRoutes: ["/", "/updates", "/teachers"],
  assets: ["/assets/index-abc.js", "/assets/styles-def.css", "/fonts/inter-latin.woff2"],
};

function navigate(pathname: string): Request {
  const request = new Request(`${ORIGIN}${pathname}`);
  Object.defineProperty(request, "mode", { value: "navigate" });
  return request;
}

describe("service worker install", () => {
  let harness: Harness;

  beforeEach(() => {
    harness = new Harness();
    harness.boot();
  });

  afterEach(() => vi.restoreAllMocks());

  it("precaches every asset in the manifest, the shell and the route HTML", async () => {
    await harness.install(MANIFEST);

    const cache = harness.caches.get(harness.precacheName)!;
    expect(cache).toBeDefined();
    expect([...cache.entries.keys()]).toEqual(
      expect.arrayContaining([
        `${ORIGIN}/assets/index-abc.js`,
        `${ORIGIN}/assets/styles-def.css`,
        `${ORIGIN}/fonts/inter-latin.woff2`,
        `${ORIGIN}/__shell`,
        `${ORIGIN}/`,
        `${ORIGIN}/updates`,
        `${ORIGIN}/teachers`,
      ]),
    );
  });

  it("names the cache after the build version", async () => {
    await harness.install(MANIFEST);
    expect(harness.precacheName).toBe("campus-path-v28-testver12345");
  });

  it("fails the install when the manifest cannot be fetched", async () => {
    harness.fetchMock.mockResolvedValue(basicResponse("nope", 404));

    await expect(harness.install(MANIFEST, false)).rejects.toThrow(/precache manifest/);
    // A half-populated cache must not be left behind claiming to be ready.
    expect(harness.caches.size).toBe(0);
  });

  it("still precaches the rest when one asset is missing", async () => {
    harness.fetchMock.mockImplementation(async (input: Request | string) => {
      const url = new URL(typeof input === "string" ? input : input.url, ORIGIN);
      if (url.pathname === "/precache-manifest.json") {
        return basicResponse(JSON.stringify(MANIFEST));
      }
      if (url.pathname === "/assets/styles-def.css") {
        return basicResponse("gone", 404);
      }
      return basicResponse(`body of ${url.pathname}`);
    });

    await harness.install(MANIFEST, false);

    const cache = harness.caches.get(harness.precacheName)!;
    expect([...cache.entries.keys()]).toContain(`${ORIGIN}/assets/index-abc.js`);
    expect([...cache.entries.keys()]).not.toContain(`${ORIGIN}/assets/styles-def.css`);
    expect([...cache.entries.keys()]).toContain(`${ORIGIN}/__shell`);
  });
});

describe("service worker fetch strategy", () => {
  let harness: Harness;

  beforeEach(async () => {
    harness = new Harness();
    harness.boot();
    await harness.install(MANIFEST);
    harness.fetchMock.mockClear();
  });

  afterEach(() => vi.restoreAllMocks());

  it("serves a precached script from the cache without touching the network", async () => {
    const res = await harness.dispatch(new Request(`${ORIGIN}/assets/index-abc.js`));

    expect(await res.text()).toBe("body of /assets/index-abc.js");
    expect(harness.fetchMock).not.toHaveBeenCalled();
  });

  it("serves a precached font from the cache", async () => {
    const res = await harness.dispatch(new Request(`${ORIGIN}/fonts/inter-latin.woff2`));

    expect(await res.text()).toBe("body of /fonts/inter-latin.woff2");
    expect(harness.fetchMock).not.toHaveBeenCalled();
  });

  it("fetches an uncached same-origin asset and caches it", async () => {
    harness.fetchMock.mockResolvedValue(basicResponse("fresh"));

    const res = await harness.dispatch(new Request(`${ORIGIN}/assets/late-chunk.js`));
    await harness.settle();

    expect(await res.text()).toBe("fresh");
    const cache = harness.caches.get(harness.precacheName)!;
    expect([...cache.entries.keys()]).toContain(`${ORIGIN}/assets/late-chunk.js`);
  });

  it("leaves API requests to the network, never the cache", async () => {
    harness.fetchMock.mockResolvedValue(basicResponse("live notices"));

    const res = await harness.dispatch(new Request(`${ORIGIN}/api/notices`));

    expect(await res.text()).toBe("live notices");
    expect(harness.fetchMock).toHaveBeenCalledOnce();
  });

  it("leaves the OAuth callback to the network", async () => {
    harness.fetchMock.mockResolvedValue(basicResponse("redirect"));

    await harness.dispatch(new Request(`${ORIGIN}/~oauth/callback`));

    expect(harness.fetchMock).toHaveBeenCalledOnce();
  });

  it("leaves the precache manifest to the network so a new build is seen", async () => {
    harness.fetchMock.mockResolvedValue(basicResponse("{}"));

    await harness.dispatch(new Request(`${ORIGIN}/precache-manifest.json`));

    expect(harness.fetchMock).toHaveBeenCalledOnce();
  });

  it("ignores anything that is not a GET", async () => {
    harness.fetchMock.mockResolvedValue(basicResponse("posted"));

    await harness.dispatch(new Request(`${ORIGIN}/assets/index-abc.js`, { method: "POST" }));

    expect(harness.fetchMock).toHaveBeenCalledOnce();
  });

  it("serves the network response for a navigation and caches it", async () => {
    harness.fetchMock.mockResolvedValue(basicResponse("<html>live</html>"));

    const res = await harness.dispatch(navigate("/cr"));
    await harness.settle();

    expect(await res.text()).toBe("<html>live</html>");
    const cache = harness.caches.get(harness.precacheName)!;
    expect([...cache.entries.keys()]).toContain(`${ORIGIN}/cr`);
  });

  it("serves the cached HTML for that URL when the network fails", async () => {
    harness.fetchMock.mockRejectedValue(new Error("offline"));

    const res = await harness.dispatch(navigate("/updates"));

    expect(await res.text()).toBe("body of /updates");
  });

  it("serves the generic shell for a URL that was never cached", async () => {
    harness.fetchMock.mockRejectedValue(new Error("offline"));

    const res = await harness.dispatch(navigate("/cr"));

    expect(await res.text()).toBe("body of /");
  });

  it("falls back within the timeout when the network hangs", async () => {
    vi.useFakeTimers();
    try {
      // A real fetch rejects with an AbortError when its signal fires; a mock
      // that ignores the signal would make the worker's timeout look broken.
      harness.fetchMock.mockImplementation(
        (_input: Request | string, init?: { signal?: AbortSignal }) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            );
          }),
      );

      const pending = harness.dispatch(navigate("/updates"));
      await vi.advanceTimersByTimeAsync(3100);

      expect(await (await pending).text()).toBe("body of /updates");
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not cache a redirect", async () => {
    const redirected = basicResponse("moved");
    Object.defineProperty(redirected, "redirected", { value: true });
    harness.fetchMock.mockResolvedValue(redirected);

    const res = await harness.dispatch(navigate("/cr"));
    await harness.settle();

    // The redirect itself is handed back rather than silently followed from cache.
    expect(res.redirected).toBe(true);
    const cache = harness.caches.get(harness.precacheName)!;
    expect([...cache.entries.keys()]).not.toContain(`${ORIGIN}/cr`);
  });

  it("does not cache an error response", async () => {
    harness.fetchMock.mockResolvedValue(basicResponse("boom", 500));

    await harness.dispatch(navigate("/cr"));
    await harness.settle();

    const cache = harness.caches.get(harness.precacheName)!;
    expect([...cache.entries.keys()]).not.toContain(`${ORIGIN}/cr`);
  });

  it("does not cache a cross-origin response", async () => {
    harness.fetchMock.mockResolvedValue(corsResponse("other origin"));

    await harness.dispatch(new Request("https://example.com/assets/index-abc.js"));
    await harness.settle();

    for (const cache of harness.caches.values()) {
      expect([...cache.entries.keys()].some((k) => k.includes("example.com"))).toBe(false);
    }
  });
});

describe("service worker cache cleanup on activate", () => {
  it("deletes the previous build's cache and keeps the current one", async () => {
    const harness = new Harness();
    harness.boot();
    await harness.install(MANIFEST);

    harness.caches.set("campus-path-v28-olderbuild", new FakeCache());
    harness.caches.set("campus-path-runtime-v28", new FakeCache());
    harness.caches.set("some-other-app-cache", new FakeCache());

    await harness.activate();

    const keys = [...harness.caches.keys()];
    expect(keys).toContain("campus-path-v28-testver12345");
    expect(keys).not.toContain("campus-path-v28-olderbuild");
    // Runtime images belong to listings, not to a build, so they survive.
    expect(keys).toContain("campus-path-runtime-v28");
    // Another app's cache on the same origin is never touched.
    expect(keys).toContain("some-other-app-cache");
  });
});

describe("service worker honest fallback", () => {
  it("explains that the app must be opened once online, in both languages", async () => {
    const harness = new Harness();
    harness.boot();
    harness.fetchMock.mockRejectedValue(new Error("offline"));

    const res = await harness.dispatch(navigate("/updates"));
    const body = await res.text();

    expect(res.status).toBe(200);
    expect(body).toContain("Open Campus Path once with internet");
    expect(body).toContain("ইন্টারনেট");
    // Self-contained: anything it referenced would itself be unreachable.
    expect(body).not.toContain("<script src");
    expect(body).not.toContain('rel="stylesheet"');
  });
});

describe("service worker sign-out", () => {
  it("drops the runtime cache but keeps the shell and assets", async () => {
    const harness = new Harness();
    harness.boot();
    await harness.install(MANIFEST);
    harness.caches.set("campus-path-runtime-v28", new FakeCache());

    let done: Promise<unknown> | null = null;
    harness.fire("message", {
      data: { type: "CLEAR_PERSONAL" },
      waitUntil: (p: Promise<unknown>) => (done = p),
    });
    await done;

    const keys = [...harness.caches.keys()];
    expect(keys).not.toContain("campus-path-runtime-v28");
    // The app still has to open offline to show the sign-in screen.
    expect(keys).toContain("campus-path-v28-testver12345");
    const cache = harness.caches.get("campus-path-v28-testver12345")!;
    expect([...cache.entries.keys()]).toContain(`${ORIGIN}/__shell`);
  });
});
