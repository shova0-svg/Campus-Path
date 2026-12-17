import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The outbox holds writes made with no connection.
 *
 * A duplicate row is the failure that matters here: a retry that reaches the
 * server after an earlier attempt already succeeded would send the same
 * feedback twice, and the student would never know.
 */

// A minimal in-memory IndexedDB, enough for the key/value store the outbox uses.
class MemoryIdb {
  data = new Map<string, unknown>();

  open() {
    const store = {
      put: (value: unknown, key: string) => {
        const request = {
          result: undefined,
          onsuccess: null as null | (() => void),
          onerror: null,
        };
        this.data.set(key, value);
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
      get: (key: string) => {
        const request = {
          result: this.data.get(key),
          onsuccess: null as null | (() => void),
          onerror: null,
        };
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
      delete: (key: string) => {
        const request = {
          result: undefined,
          onsuccess: null as null | (() => void),
          onerror: null,
        };
        this.data.delete(key);
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
      getAllKeys: () => {
        const request = {
          result: [...this.data.keys()],
          onsuccess: null as null | (() => void),
          onerror: null,
        };
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
      getAll: () => {
        const request = {
          result: [...this.data.values()],
          onsuccess: null as null | (() => void),
          onerror: null,
        };
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
      clear: () => {
        const request = {
          result: undefined,
          onsuccess: null as null | (() => void),
          onerror: null,
        };
        this.data.clear();
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
    };
    return {
      objectStoreNames: { contains: (n: string) => n === "kv" },
      transaction: () => ({
        objectStore: () => store,
        onabort: null,
        onerror: null,
      }),
    };
  }
}

const idb = new MemoryIdb();

vi.mock("@/lib/idb", () => ({
  idbGet: async (key: string) => idb.data.get(key),
  idbSet: async (key: string, value: unknown) => {
    idb.data.set(key, value);
  },
  idbDelete: async (key: string) => {
    idb.data.delete(key);
  },
  idbKeys: async () => [...idb.data.keys()],
  idbClear: async () => {
    idb.data.clear();
  },
  isQuotaError: () => false,
  requestPersistentStorage: async () => false,
  storageEstimate: async () => ({}),
}));

vi.mock("@/lib/app-log", () => ({ logInfo: () => {}, logWarn: () => {}, logError: () => {} }));

const { enqueue, flushOutbox, listOutbox, clearOutbox, outboxCount } = await import("@/lib/outbox");

beforeEach(async () => {
  idb.data.clear();
  await clearOutbox();
});

afterEach(() => vi.restoreAllMocks());

describe("outbox queueing", () => {
  it("queues a write and reports it", async () => {
    await enqueue("feedback", { message: "the room number is wrong" });

    const entries = await listOutbox();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.kind).toBe("feedback");
    expect(outboxCount()).toBe(1);
  });

  it("does not queue the same write twice", async () => {
    await enqueue("feedback", { message: "same" });
    await enqueue("feedback", { message: "same" });

    expect(await listOutbox()).toHaveLength(1);
  });

  it("queues different writes separately", async () => {
    await enqueue("feedback", { message: "one" });
    await enqueue("feedback", { message: "two" });

    expect(await listOutbox()).toHaveLength(2);
  });

  it("queues a settings change as its own kind", async () => {
    await enqueue("settings", { reminderEnabled: true });

    expect((await listOutbox())[0]?.kind).toBe("settings");
  });
});

describe("outbox flushing", () => {
  it("sends everything and empties the queue", async () => {
    await enqueue("feedback", { message: "one" });
    await enqueue("feedback", { message: "two" });
    const sent: string[] = [];

    await flushOutbox(async (entry) => {
      sent.push(entry.id);
    });

    expect(sent).toHaveLength(2);
    expect(await listOutbox()).toHaveLength(0);
  });

  it("sends oldest first, so writes replay in the order they were made", async () => {
    await enqueue("feedback", { message: "first" });
    await enqueue("feedback", { message: "second" });
    await enqueue("feedback", { message: "third" });
    const order: unknown[] = [];

    await flushOutbox(async (entry) => {
      order.push((entry.payload as { message: string }).message);
    });

    expect(order).toEqual(["first", "second", "third"]);
  });

  it("keeps an entry that failed and records the attempt", async () => {
    await enqueue("feedback", { message: "one" });

    await flushOutbox(async () => {
      throw new Error("offline");
    });

    const entries = await listOutbox();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.attempts).toBe(1);
  });

  it("stops at the first failure instead of hammering the rest", async () => {
    await enqueue("feedback", { message: "one" });
    await enqueue("feedback", { message: "two" });
    const sent: string[] = [];

    await flushOutbox(async (entry) => {
      sent.push(entry.id);
      throw new Error("offline");
    });

    // Only the first was attempted: if it could not reach the server, neither
    // can the rest, and retrying them all wastes the student's data.
    expect(sent).toHaveLength(1);
    expect(await listOutbox()).toHaveLength(2);
  });

  it("backs off before retrying a failed entry", async () => {
    await enqueue("feedback", { message: "one" });
    await flushOutbox(async () => {
      throw new Error("offline");
    });

    const entry = (await listOutbox())[0]!;
    expect(entry.nextAttemptAt).toBeGreaterThan(Date.now());

    // A flush before the backoff expires must not attempt it again.
    const send = vi.fn(async () => {});
    await flushOutbox(send);
    expect(send).not.toHaveBeenCalled();
  });

  it("retries once the backoff has passed", async () => {
    await enqueue("feedback", { message: "one" });
    await flushOutbox(async () => {
      throw new Error("offline");
    });

    const send = vi.fn(async () => {});
    await flushOutbox(send, Date.now() + 10 * 60_000);

    expect(send).toHaveBeenCalledOnce();
    expect(await listOutbox()).toHaveLength(0);
  });

  it("does not send the same entry twice when a retry follows a success", async () => {
    await enqueue("feedback", { message: "one" });
    const sent: string[] = [];

    await flushOutbox(async (entry) => {
      sent.push(entry.id);
    });
    await flushOutbox(async (entry) => {
      sent.push(entry.id);
    });

    expect(sent).toHaveLength(1);
  });

  it("drops an entry the server will never accept", async () => {
    await enqueue("feedback", { message: "one" });

    for (let i = 0; i < 9; i++) {
      await flushOutbox(
        async () => {
          throw new Error("rejected");
        },
        Date.now() + i * 10 * 60_000,
      );
    }

    expect(await listOutbox()).toHaveLength(0);
  });
});

describe("outbox sign-out", () => {
  it("leaves nothing behind for the next person on the device", async () => {
    await enqueue("feedback", { message: "private" });
    await enqueue("settings", { reminderEnabled: true });

    await clearOutbox();

    expect(await listOutbox()).toHaveLength(0);
    expect(outboxCount()).toBe(0);
  });
});
