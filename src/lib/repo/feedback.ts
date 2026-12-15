import { db } from "./client";
import type { FeedbackDraft } from "@/lib/feedback";
import type { UsageEvent } from "@/lib/stats";

export interface FeedbackRow extends FeedbackDraft {
  id: string;
  user_id: string | null;
  institute_id: string;
  created_at: string;
}

/** One student's verdict on one AI answer. */
export interface AiFeedbackRow {
  id: string;
  user_id: string;
  institute_id: string;
  answer_id: string;
  vote: "up" | "down" | null;
  reported: boolean;
  reason: string;
  question: string;
  answer: string;
  request_id: string;
  created_at: string;
  updated_at: string;
}

export interface AiFeedbackDraft {
  answerId: string;
  vote: "up" | "down" | null;
  reported: boolean;
  reason: string;
  question: string;
  answer: string;
  requestId: string;
}

/**
 * Record a vote and/or a report on one AI answer.
 *
 * Upserts on (user_id, answer_id) so tapping the thumb five times is one vote, not
 * five — a plain insert inflated every count. A vote and a report are separate
 * columns so reporting an answer neither erases a vote nor implies one.
 *
 * Only the columns for this call are written; `vote: null` leaves any existing vote
 * alone, so a report never clears the thumb the student already gave.
 */
export async function submitAiFeedback(
  userId: string,
  instituteId: string,
  draft: AiFeedbackDraft,
): Promise<void> {
  const patch: Record<string, unknown> = {
    user_id: userId,
    institute_id: instituteId,
    answer_id: draft.answerId,
    question: draft.question,
    answer: draft.answer,
    request_id: draft.requestId,
  };
  if (draft.vote) patch["vote"] = draft.vote;
  if (draft.reported) {
    patch["reported"] = true;
    patch["reason"] = draft.reason;
  }

  const { error } = await db.from("ai_feedback").upsert(patch, { onConflict: "user_id,answer_id" });
  if (error) throw error;
}

export async function listAiFeedback(instituteId: string): Promise<AiFeedbackRow[]> {
  const { data, error } = await db
    .from("ai_feedback")
    .select("*")
    .eq("institute_id", instituteId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as AiFeedbackRow[];
}

export async function submitFeedback(
  userId: string | null,
  instituteId: string,
  draft: FeedbackDraft,
): Promise<void> {
  const { error } = await db.from("feedback").insert({
    user_id: userId,
    institute_id: instituteId,
    rating: draft.rating,
    category: draft.category,
    message: draft.message.trim(),
    page: draft.page,
  });
  if (error) throw error;
}

export async function listFeedback(instituteId: string): Promise<FeedbackRow[]> {
  const { data, error } = await db
    .from("feedback")
    .select("*")
    .eq("institute_id", instituteId)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []) as FeedbackRow[];
}

export async function listUsageEvents(instituteId: string, days = 30): Promise<UsageEvent[]> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await db
    .from("usage_events")
    .select("user_id, institute_id, event, meta, created_at")
    .eq("institute_id", instituteId)
    .gte("created_at", since);
  if (error) throw error;
  return (data ?? []) as UsageEvent[];
}
