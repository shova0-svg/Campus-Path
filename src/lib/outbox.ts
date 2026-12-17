/**
 * The offline outbox.
 *
 * A small queue of low-risk writes that are made while there is no connection
 * and sent when it comes back. It exists so that feedback typed on a bus, or a
 * settings change made in a basement, is not silently lost.
 *
 * It deliberately holds only writes that cannot conflict:
 *   - feedback  — an append-only row, nothing to overwrite
 *   - settings  — last write wins, and the student is the only writer
 *
 * "Mark updates as seen" is not queued: it is a per-device marker kept in local
 * storage and nothing is sent anywhere, so there is nothing to replay.
 *
 * Everything else stays online-only. A shop listing, a class update or an admin
 * edit made against a stale copy of the data would overwrite someone else's
 * change without the student ever seeing the conflict, so those actions show a
 * "needs internet" message instead of being queued.
 *
 * Entries live in IndexedDB so they survive the tab being closed. Sends are
 * idempotent: a failed attempt leaves the entry with its id intact, so a retry
 * that succeeds after the server already accepted it does not create a second
 * row.
 */

import { idbClear, idbDelete, idbGet, idbKeys, idbSet } from "@/lib/idb";
import { logInfo, logWarn } from "@/lib/app-log";

const PREFIX = "outbox:";

export type OutboxKind = "feedback" | "settings";

export interface OutboxEntry {
  /** Stable id. Used as the dedupe key and carried into the request. */
  id: string;
  kind: OutboxKind;
  /** Payload for the sender. */
  payload: unknown;
  /** Epoch milliseconds the write was made on the device. */
  createdAt: number;
  /** How many send attempts have failed so far. */
  attempts: number;
  /** Epoch milliseconds before which no further attempt is made. */
  nextAttemptAt: number;
}

export type Sender = (entry: OutboxEntry) => Promise<void>;

type Listener = (entries: OutboxEntry[]) => void;

const listeners = new Set<Listener>();
let cached: OutboxEntry[] | null = null;
let flushing: Promise<void> | null = null;

/** Base delay before a retry; doubles per attempt. */
const BASE_BACKOFF_MS = 2_000;
/** Ceiling so a long-offline entry is not pushed hours into the future. */
const MAX_BACKOFF_MS = 60_000;
/** After this many failures an entry is dropped and reported. */
const MAX_ATTEMPTS = 8;

function backoff(attempts: number): number {
  return Math.min(BASE_BACKOFF_MS * 2 ** attempts, MAX_BACKOFF_MS);
}

function makeId(kind: OutboxKind, payload: unknown): string {
  // The id is derived from the content so that queueing the same write twice —
  // a double tap, a re-render, a retry after a partial failure — produces one
  // entry rather than two.
  const basis = JSON.stringify({ kind, payload });
  let hash = 5381;
  for (let i = 0; i < basis.length; i++) {
    hash = ((hash << 5) + hash + basis.charCodeAt(i)) | 0;
  }
  return `${kind}-${(hash >>> 0).toString(36)}-${basis.length.toString(36)}`;
}

async function readAll(): Promise<OutboxEntry[]> {
  if (cached) return cached;
  const keys = (await idbKeys()).filter((key) => key.startsWith(PREFIX));
  const entries: OutboxEntry[] = [];
  for (const key of keys) {
    const entry = await idbGet<OutboxEntry>(key);
    if (entry && typeof entry === "object" && typeof entry.id === "string") entries.push(entry);
  }
  // Oldest first, so writes are replayed in the order the student made them.
  entries.sort((a, b) => a.createdAt - b.createdAt);
  cached = entries;
  return entries;
}

function publish(entries: OutboxEntry[]): void {
  cached = entries;
  listeners.forEach((fn) => fn(entries));
}

/** Every queued write, oldest first. */
export async function listOutbox(): Promise<OutboxEntry[]> {
  return readAll();
}

export function subscribeOutbox(listener: Listener): () => void {
  listeners.add(listener);
  void readAll().then(publish);
  return () => listeners.delete(listener);
}

/** How many writes are waiting. Cheap after the first read. */
export function outboxCount(): number {
  return cached?.length ?? 0;
}

/**
 * Queues a write, or returns the existing entry when the same write is already
 * waiting.
 */
export async function enqueue(kind: OutboxKind, payload: unknown): Promise<OutboxEntry> {
  const entries = await readAll();
  const id = makeId(kind, payload);
  const existing = entries.find((entry) => entry.id === id);
  if (existing) return existing;

  const entry: OutboxEntry = {
    id,
    kind,
    payload,
    createdAt: Date.now(),
    attempts: 0,
    nextAttemptAt: 0,
  };
  await idbSet(`${PREFIX}${id}`, entry);
  publish([...entries, entry]);
  return entry;
}

/**
 * Sends everything that is due, in the order it was made.
 *
 * A failure stops the run: if the first write cannot reach the server the
 * connection is not back yet, and hammering the rest wastes the student's data.
 * The entry that failed is left in place with a backoff.
 */
export async function flushOutbox(send: Sender, now: number = Date.now()): Promise<void> {
  if (flushing) return flushing;

  flushing = (async () => {
    const entries = await readAll();
    if (entries.length === 0) return;

    let remaining = [...entries];
    for (const entry of entries) {
      if (entry.nextAttemptAt > now) continue;
      try {
        await send(entry);
        await idbDelete(`${PREFIX}${entry.id}`);
        remaining = remaining.filter((other) => other.id !== entry.id);
        publish(remaining);
      } catch (error) {
        const attempts = entry.attempts + 1;
        if (attempts >= MAX_ATTEMPTS) {
          // Giving up is better than retrying forever on a write the server
          // will never accept.
          logWarn("outbox entry dropped after repeated failures", {
            id: entry.id,
            kind: entry.kind,
            error: String(error),
          });
          await idbDelete(`${PREFIX}${entry.id}`);
          remaining = remaining.filter((other) => other.id !== entry.id);
          publish(remaining);
          continue;
        }
        const updated: OutboxEntry = {
          ...entry,
          attempts,
          nextAttemptAt: now + backoff(attempts),
        };
        await idbSet(`${PREFIX}${entry.id}`, updated);
        remaining = remaining.map((other) => (other.id === entry.id ? updated : other));
        publish(remaining);
        // The connection is not there yet; the rest can wait for the next run.
        break;
      }
    }
  })();

  try {
    await flushing;
  } finally {
    flushing = null;
  }
}

/** Drops everything. Sign-out must not leave another person's writes behind. */
export async function clearOutbox(): Promise<void> {
  const keys = (await idbKeys()).filter((key) => key.startsWith(PREFIX));
  for (const key of keys) await idbDelete(key);
  publish([]);
}

/** Drops the whole database, used by sign-out. */
export async function clearOutboxStore(): Promise<void> {
  cached = null;
  try {
    await idbClear();
  } catch {
    // Already gone.
  }
  publish([]);
}

/**
 * Starts flushing whenever the connection comes back.
 *
 * Returns a cleanup function. `online` alone is not trusted — it fires on a
 * captive portal too — so the caller is expected to flush after a successful
 * reachability probe as well.
 */
export function startOutbox(send: Sender): () => void {
  const flush = () => {
    void flushOutbox(send).then(() => {
      if (outboxCount() === 0) logInfo("outbox drained");
    });
  };
  const onVisible = () => {
    if (document.visibilityState === "visible") flush();
  };
  window.addEventListener("online", flush);
  document.addEventListener("visibilitychange", onVisible);
  flush();
  return () => {
    window.removeEventListener("online", flush);
    document.removeEventListener("visibilitychange", onVisible);
  };
}
