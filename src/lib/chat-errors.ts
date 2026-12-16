import type { ChatErrorCode } from "../../supabase/functions/_shared/chat-turns";

export type { ChatErrorCode };

const MESSAGES: Record<ChatErrorCode, { bn: string; en: string }> = {
  limit: {
    bn: "আজকের প্রশ্নের সীমা শেষ — কাল আবার চেষ্টা করুন।",
    en: "You've used today's questions — try again tomorrow.",
  },
  busy: {
    bn: "AI এখন ব্যস্ত — কিছুক্ষণ পরে আবার চেষ্টা করুন।",
    en: "AI is busy right now — please try again shortly.",
  },
  offline: {
    bn: "ইন্টারনেট সংযোগ নেই — সংযোগ ফিরলে আবার চেষ্টা করুন।",
    en: "No internet connection — retry when you are online.",
  },
  timeout: {
    bn: "উত্তর আনতে অনেকক্ষণ লেগেছে — আবার চেষ্টা করুন।",
    en: "The answer took too long — please retry.",
  },
  disabled: {
    bn: "AI সেবা এখন বন্ধ আছে।",
    en: "AI service is disabled right now.",
  },
  unauthenticated: {
    bn: "সেশন শেষ হয়েছে — আবার লগইন করুন।",
    en: "Your session expired — please sign in again.",
  },
  cancelled: {
    bn: "বাতিল করা হয়েছে।",
    en: "Cancelled.",
  },
  generic: {
    bn: "উত্তর আনতে সমস্যা হয়েছে — আবার চেষ্টা করুন।",
    en: "Couldn't get an answer — please retry.",
  },
};

export function chatErrorMessage(code: ChatErrorCode, requestId?: string): string {
  const message = MESSAGES[code] ?? MESSAGES.generic;
  const ref = requestId ? ` Ref: ${requestId}` : "";
  return `${message.bn} ${message.en}${ref}`.trim();
}

/** Codes the server can actually put in `error.code`. */
const SERVER_CODES = ["limit", "busy", "disabled", "unauthenticated"] as const;

/**
 * Map an HTTP response to a code the UI can explain.
 *
 * The body code wins over the status. The server emits distinct codes on the SAME status —
 * `busy` and `limit` are both 429, `disabled` and `busy` are both 503 — so a status-first
 * check told a student "Daily limit reached" when the AI was merely busy, and "AI is busy"
 * when the service was switched off. Status is only the fallback for a response with no
 * usable body (a gateway error, a truncated proxy response).
 */
export function codeFromHttp(status: number, bodyCode?: string): ChatErrorCode {
  if (bodyCode && (SERVER_CODES as readonly string[]).includes(bodyCode))
    return bodyCode as ChatErrorCode;
  if (status === 401) return "unauthenticated";
  if (status === 403) return "disabled";
  if (status === 429) return "limit";
  if (status === 503) return "busy";
  return "generic";
}

/**
 * Whether pressing Retry could plausibly produce a different answer.
 *
 * A daily limit resets tomorrow, a disabled service and an expired session need an action
 * from someone else. Offering Retry there just burns the student's taps on a guaranteed
 * failure, so those codes get an explanation instead.
 */
export function isWorthRetrying(code: ChatErrorCode | undefined): boolean {
  return code !== "limit" && code !== "disabled" && code !== "unauthenticated";
}
