/**
 * Pure chat-turn state machine for the Campus AI dialog.
 *
 * No React, no DOM, no side effects — so every lifecycle bug is testable in isolation
 * and the component becomes a thin `useReducer` wrapper.
 *
 * Two invariants the old index-based code could not hold:
 *  - Turns are addressed by `id`, never by array index, so a retry cannot drift onto
 *    a neighbouring turn.
 *  - Every async continuation carries the `epoch` it started under and is discarded
 *    once the epoch moves on, so clearing mid-request cannot resurrect an answer.
 */

export type ChatErrorCode =
  | "limit"
  | "busy"
  | "offline"
  | "timeout"
  | "disabled"
  | "unauthenticated"
  | "cancelled"
  | "generic";

export type TurnStatus = "pending" | "sent" | "failed" | "cancelled" | "timeout";

export type ChatMode = "campus" | "general" | "mixed";

export type Source = { screen: string; lastUpdated: string | null };

export type Turn = {
  id: string;
  role: "user" | "assistant";
  content: string;
  status?: TurnStatus | undefined;
  errorCode?: ChatErrorCode | undefined;
  requestId?: string | undefined;
  sources?: Source[] | undefined;
  deepLink?: string | undefined;
  mode?: ChatMode | undefined;
  vote?: "up" | "down" | undefined;
  suggestions?: string[] | undefined;
  /** The question this answer replied to, so a report can quote both sides. */
  question?: string | undefined;
  /** Whether the student reported this answer, and what they said was wrong. */
  reported?: boolean | undefined;
  reportReason?: string | undefined;
};

export type ChatState = {
  turns: Turn[];
  busy: boolean;
  notice: string;
  /** Bumped by `clear`; stale continuations are dropped. */
  epoch: number;
};

export type ChatAction =
  | { type: "submit"; id: string; content: string }
  | {
      type: "succeed";
      epoch: number;
      turnId: string;
      answerId: string;
      answer: string;
      /** Carried onto the answer so a report can be traced to the server log line. */
      requestId?: string | undefined;
      sources?: Source[] | undefined;
      deepLink?: string | undefined;
      mode?: ChatMode | undefined;
      suggestions?: string[] | undefined;
    }
  | {
      type: "fail";
      epoch: number;
      turnId: string;
      code: ChatErrorCode;
      requestId?: string | undefined;
    }
  | { type: "cancel"; turnId: string }
  | { type: "clear" }
  | { type: "retry"; id: string; turnId: string }
  | { type: "vote"; turnId: string; vote: "up" | "down" }
  | { type: "report"; turnId: string; reason: string }
  | { type: "notice"; notice: string };

export const initialChatState: ChatState = { turns: [], busy: false, notice: "", epoch: 0 };

/** Terminal statuses are what makes a turn retryable — `pending` never is. */
export const isRetryable = (status: TurnStatus | undefined): boolean =>
  status === "failed" || status === "cancelled" || status === "timeout";

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "submit": {
      const turn: Turn = {
        id: action.id,
        role: "user",
        content: action.content,
        status: "pending",
      };
      return { ...state, turns: [...state.turns, turn], busy: true, notice: "" };
    }

    case "retry": {
      const at = state.turns.findIndex((t) => t.id === action.turnId);
      const target = state.turns[at];
      // Only a user turn can be retried, and only from a terminal status.
      if (!target || target.role !== "user" || !isRetryable(target.status)) return state;

      const fresh: Turn = {
        id: action.id,
        role: "user",
        content: target.content,
        status: "pending",
      };
      // Drop the stale answer that belongs to THIS turn — and only that one. A following
      // user turn is never removed: doing so was the original orphaning bug.
      const hasStaleAnswer = state.turns[at + 1]?.role === "assistant";
      const turns = [
        ...state.turns.slice(0, at),
        fresh,
        ...state.turns.slice(at + (hasStaleAnswer ? 2 : 1)),
      ];
      return { ...state, turns, busy: true, notice: "" };
    }

    case "succeed": {
      // The dialog was cleared (or the turn replaced) while the request was in flight.
      if (action.epoch !== state.epoch) return state;
      const at = state.turns.findIndex((t) => t.id === action.turnId);
      if (at < 0 || state.turns[at]?.role !== "user" || state.turns[at]?.status !== "pending")
        return state;

      const answer: Turn = { id: action.answerId, role: "assistant", content: action.answer };
      if (action.requestId) answer.requestId = action.requestId;
      if (action.sources) answer.sources = action.sources;
      if (action.deepLink) answer.deepLink = action.deepLink;
      if (action.mode) answer.mode = action.mode;
      if (action.suggestions?.length) answer.suggestions = action.suggestions;
      // The answer is what a student votes on or reports, so it carries the question
      // it replied to. Without this a report said only "Wrong answer".
      answer.question = state.turns[at]?.content ?? "";

      const turns = [...state.turns];
      turns[at] = { ...turns[at]!, status: "sent" };
      turns.splice(at + 1, 0, answer);
      return { ...state, turns, busy: false, notice: "" };
    }

    case "fail": {
      if (action.epoch !== state.epoch) return state;
      const at = state.turns.findIndex((t) => t.id === action.turnId);
      if (at < 0 || state.turns[at]?.status !== "pending") return state;

      const status: TurnStatus =
        action.code === "cancelled"
          ? "cancelled"
          : action.code === "timeout"
            ? "timeout"
            : "failed";
      const turns = [...state.turns];
      turns[at] = { ...turns[at]!, status, errorCode: action.code, requestId: action.requestId };
      return { ...state, turns, busy: false };
    }

    case "cancel": {
      const at = state.turns.findIndex((t) => t.id === action.turnId);
      if (at < 0 || state.turns[at]?.status !== "pending") return { ...state, busy: false };
      const turns = [...state.turns];
      turns[at] = { ...turns[at]!, status: "cancelled", errorCode: "cancelled" };
      return { ...state, turns, busy: false };
    }

    case "clear":
      // Bumping the epoch is what makes any in-flight response a no-op on arrival.
      return { turns: [], busy: false, notice: "", epoch: state.epoch + 1 };

    case "vote": {
      const at = state.turns.findIndex((t) => t.id === action.turnId);
      if (at < 0) return state;
      const turns = [...state.turns];
      turns[at] = { ...turns[at]!, vote: action.vote };
      return { ...state, turns };
    }

    case "report": {
      const at = state.turns.findIndex((t) => t.id === action.turnId);
      if (at < 0) return state;
      const turns = [...state.turns];
      // `reported` is separate from `vote`: reporting must not erase a vote cast on the
      // same answer, and a vote must not imply a report.
      turns[at] = { ...turns[at]!, reported: true, reportReason: action.reason };
      return { ...state, turns };
    }

    case "notice":
      return { ...state, notice: action.notice };
  }
}
