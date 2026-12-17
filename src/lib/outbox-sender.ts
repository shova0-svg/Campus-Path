/**
 * Sends queued writes when the connection is back.
 *
 * Kept apart from the queue itself so the queue can be unit-tested without a
 * database, and so the app has one place that knows how each kind of write is
 * actually performed.
 */

import { submitFeedback } from "@/lib/repo/feedback";
import { saveStudentProfile } from "@/lib/repo/student";
import { parseStudent, STUDENT_KEY, type StudentProfile } from "@/lib/student";
import { safeGet } from "@/lib/storage";
import { startOutbox, type OutboxEntry, type Sender } from "@/lib/outbox";
import { probeReachable } from "@/hooks/use-connectivity";
import { logWarn } from "@/lib/app-log";

interface FeedbackPayload {
  userId: string | null;
  instituteId: string;
  draft: Parameters<typeof submitFeedback>[2];
}

interface SettingsPayload {
  userId: string;
  profile: StudentProfile;
  reminderEnabled: boolean;
}

async function sendFeedback(payload: FeedbackPayload): Promise<void> {
  await submitFeedback(payload.userId, payload.instituteId, payload.draft);
}

async function sendSettings(payload: SettingsPayload): Promise<void> {
  await saveStudentProfile(payload.userId, payload.profile, payload.reminderEnabled);
}

export const sendOutboxEntry: Sender = async (entry: OutboxEntry) => {
  switch (entry.kind) {
    case "feedback":
      await sendFeedback(entry.payload as FeedbackPayload);
      return;
    case "settings":
      await sendSettings(entry.payload as SettingsPayload);
      return;
    default:
      // An unknown kind can never be sent; dropping it is better than retrying
      // forever.
      logWarn("unknown outbox kind", { kind: entry.kind });
  }
};

/**
 * Starts flushing, and flushes again once the network is confirmed reachable.
 *
 * The `online` event fires on a captive portal too, so a successful probe is
 * what actually gates the send.
 */
export function startOutboxFlushing(): () => void {
  const stop = startOutbox(sendOutboxEntry);

  const flushWhenReachable = () => {
    void probeReachable().then((ok) => {
      if (!ok) return;
      void import("@/lib/outbox").then(({ flushOutbox }) => flushOutbox(sendOutboxEntry));
    });
  };

  window.addEventListener("online", flushWhenReachable);
  document.addEventListener("visibilitychange", flushWhenReachable);

  return () => {
    stop();
    window.removeEventListener("online", flushWhenReachable);
    document.removeEventListener("visibilitychange", flushWhenReachable);
  };
}

/**
 * Queues a profile change made while offline.
 *
 * Only the profile fields the student owns are queued. `reminder_enabled` is
 * included because it is the same row and the same writer, so there is nothing
 * to conflict with.
 */
export async function queueSettingsChange(userId: string, reminderEnabled: boolean): Promise<void> {
  const profile = parseStudent(safeGet(STUDENT_KEY));
  if (!profile) return;
  const { enqueue } = await import("@/lib/outbox");
  await enqueue("settings", { userId, profile, reminderEnabled } satisfies SettingsPayload);
}
