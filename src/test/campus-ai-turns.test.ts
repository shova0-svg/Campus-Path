import { describe, expect, it } from "vitest";
import {
  chatReducer,
  initialChatState,
  isRetryable,
  type ChatAction,
  type ChatState,
  type Turn,
} from "../../supabase/functions/_shared/chat-turns";
import { completedPairs } from "../../supabase/functions/_shared/chat-history";

const run = (state: ChatState, ...actions: ChatAction[]) => actions.reduce(chatReducer, state);

const user = (id: string, content: string, status: Turn["status"]): Turn => ({
  id,
  role: "user",
  content,
  status,
});
const answer = (id: string, content: string): Turn => ({
  id,
  role: "assistant",
  content,
});
const show = (turns: Turn[]) =>
  turns.map((t) => `${t.role[0]}:${t.content}${t.status ? `(${t.status})` : ""}`).join(" ");

describe("chat turn reducer", () => {
  it("submits a pending user turn and marks the chat busy", () => {
    const next = chatReducer(initialChatState, {
      type: "submit",
      id: "q1",
      content: "routine?",
    });
    expect(next.turns).toHaveLength(1);
    expect(next.turns[0]).toMatchObject({ id: "q1", role: "user", status: "pending" });
    expect(next.busy).toBe(true);
  });

  it("answers a pending turn and inserts the reply directly after it", () => {
    const next = run(
      initialChatState,
      { type: "submit", id: "q1", content: "routine?" },
      { type: "succeed", epoch: 0, turnId: "q1", answerId: "a1", answer: "here you go" },
    );
    expect(show(next.turns)).toBe("u:routine?(sent) a:here you go");
    expect(next.busy).toBe(false);
  });

  describe("retry — the bug this reducer exists to prevent", () => {
    // The old index-based implementation removed slots [i, i+1] unconditionally, so a
    // following USER turn was deleted and its answer was orphaned onto the retried turn.
    const transcript = (): ChatState => ({
      ...initialChatState,
      turns: [
        user("q1", "Q1", "sent"),
        answer("a1", "A1"),
        user("q2", "Q2", "failed"),
        user("q3", "Q3", "sent"),
        answer("a3", "A3"),
      ],
    });

    it("preserves the following user turn and its answer", () => {
      const next = chatReducer(transcript(), { type: "retry", id: "q2b", turnId: "q2" });
      expect(show(next.turns)).toBe("u:Q1(sent) a:A1 u:Q2(pending) u:Q3(sent) a:A3");
    });

    it("keeps the later pair intact in the history sent to the server", () => {
      const next = chatReducer(transcript(), { type: "retry", id: "q2b", turnId: "q2" });
      // Q2 is pending, so completedPairs must skip it and still reach Q3/A3.
      expect(show(completedPairs(next.turns))).toBe("u:Q1(sent) a:A1 u:Q3(sent) a:A3");
    });

    it("removes only the stale answer attached to the retried turn", () => {
      const state: ChatState = {
        ...initialChatState,
        turns: [
          user("q1", "Q1", "sent"),
          answer("a1", "A1"),
          user("q2", "Q2", "failed"),
          answer("a2", "A2 stale"),
        ],
      };
      const next = chatReducer(state, { type: "retry", id: "q2b", turnId: "q2" });
      expect(show(next.turns)).toBe("u:Q1(sent) a:A1 u:Q2(pending)");
      expect(next.turns.some((t) => t.content === "A2 stale")).toBe(false);
    });

    it("preserves every later pair when several follow the retried turn", () => {
      const state: ChatState = {
        ...initialChatState,
        turns: [
          user("q1", "Q1", "sent"),
          answer("a1", "A1"),
          user("q2", "Q2", "cancelled"),
          user("q3", "Q3", "sent"),
          answer("a3", "A3"),
          user("q4", "Q4", "sent"),
          answer("a4", "A4"),
        ],
      };
      const next = chatReducer(state, { type: "retry", id: "q2b", turnId: "q2" });
      expect(show(next.turns)).toBe(
        "u:Q1(sent) a:A1 u:Q2(pending) u:Q3(sent) a:A3 u:Q4(sent) a:A4",
      );
    });

    it("gives the retried turn a new id so React cannot reuse the old node", () => {
      const next = chatReducer(transcript(), { type: "retry", id: "q2b", turnId: "q2" });
      const retried = next.turns.find((t) => t.content === "Q2");
      expect(retried?.id).toBe("q2b");
      expect(retried?.status).toBe("pending");
      expect(retried?.errorCode).toBeUndefined();
    });

    it("refuses to retry a turn that is not in a terminal state", () => {
      const state: ChatState = {
        ...initialChatState,
        busy: true,
        turns: [user("q1", "Q1", "pending")],
      };
      expect(chatReducer(state, { type: "retry", id: "q1b", turnId: "q1" })).toBe(state);
    });

    it("refuses to retry a sent turn", () => {
      const state: ChatState = {
        ...initialChatState,
        turns: [user("q1", "Q1", "sent"), answer("a1", "A1")],
      };
      expect(chatReducer(state, { type: "retry", id: "q1b", turnId: "q1" })).toBe(state);
    });

    it("is a no-op for an unknown turn id", () => {
      const state = transcript();
      expect(chatReducer(state, { type: "retry", id: "x", turnId: "nope" })).toBe(state);
    });

    it("never mutates the input state", () => {
      const state = transcript();
      const snapshot = JSON.stringify(state);
      chatReducer(state, { type: "retry", id: "q2b", turnId: "q2" });
      expect(JSON.stringify(state)).toBe(snapshot);
    });
  });

  describe("cancel", () => {
    it("marks the pending turn cancelled so it becomes retryable", () => {
      const next = run(
        initialChatState,
        { type: "submit", id: "q1", content: "Q1" },
        { type: "cancel", turnId: "q1" },
      );
      expect(next.turns[0]?.status).toBe("cancelled");
      expect(next.busy).toBe(false);
      expect(isRetryable(next.turns[0]?.status)).toBe(true);
    });

    it("leaves no turn pending — the old code left one spinning forever", () => {
      const next = run(
        initialChatState,
        { type: "submit", id: "q1", content: "Q1" },
        { type: "cancel", turnId: "q1" },
      );
      expect(next.turns.some((t) => t.status === "pending")).toBe(false);
    });

    it("is a no-op on an already answered turn", () => {
      const state = run(
        initialChatState,
        { type: "submit", id: "q1", content: "Q1" },
        { type: "succeed", epoch: 0, turnId: "q1", answerId: "a1", answer: "A1" },
      );
      const next = chatReducer(state, { type: "cancel", turnId: "q1" });
      expect(next.turns[0]?.status).toBe("sent");
      expect(next.turns).toHaveLength(2);
    });
  });

  describe("clear — epoch guard against in-flight responses", () => {
    it("empties the transcript and bumps the epoch", () => {
      const state = run(
        initialChatState,
        { type: "submit", id: "q1", content: "Q1" },
        { type: "succeed", epoch: 0, turnId: "q1", answerId: "a1", answer: "A1" },
      );
      const next = chatReducer(state, { type: "clear" });
      expect(next.turns).toEqual([]);
      expect(next.epoch).toBe(1);
      expect(next.busy).toBe(false);
    });

    it("discards an answer that arrives after the chat was cleared", () => {
      const cleared = run(
        initialChatState,
        { type: "submit", id: "q1", content: "Q1" },
        { type: "clear" },
      );
      // The request started under epoch 0 and resolves after the clear.
      const late = chatReducer(cleared, {
        type: "succeed",
        epoch: 0,
        turnId: "q1",
        answerId: "a1",
        answer: "ghost answer",
      });
      expect(late.turns).toEqual([]);
      expect(late).toBe(cleared);
    });

    it("discards a failure that arrives after the chat was cleared", () => {
      const cleared = run(
        initialChatState,
        { type: "submit", id: "q1", content: "Q1" },
        { type: "clear" },
      );
      const late = chatReducer(cleared, {
        type: "fail",
        epoch: 0,
        turnId: "q1",
        code: "busy",
      });
      expect(late).toBe(cleared);
    });

    it("accepts a response under the current epoch after a clear", () => {
      const cleared = run(
        initialChatState,
        { type: "submit", id: "q1", content: "Q1" },
        { type: "clear" },
        { type: "submit", id: "q2", content: "Q2" },
      );
      const next = chatReducer(cleared, {
        type: "succeed",
        epoch: 1,
        turnId: "q2",
        answerId: "a2",
        answer: "A2",
      });
      expect(show(next.turns)).toBe("u:Q2(sent) a:A2");
    });
  });

  describe("fail", () => {
    it("records the error code and request id on the turn", () => {
      const next = run(
        initialChatState,
        { type: "submit", id: "q1", content: "Q1" },
        { type: "fail", epoch: 0, turnId: "q1", code: "limit", requestId: "abc12345" },
      );
      expect(next.turns[0]).toMatchObject({
        status: "failed",
        errorCode: "limit",
        requestId: "abc12345",
      });
      expect(next.busy).toBe(false);
    });

    it("maps a timeout to its own terminal status", () => {
      const next = run(
        initialChatState,
        { type: "submit", id: "q1", content: "Q1" },
        { type: "fail", epoch: 0, turnId: "q1", code: "timeout" },
      );
      expect(next.turns[0]?.status).toBe("timeout");
      expect(isRetryable(next.turns[0]?.status)).toBe(true);
    });

    it("ignores a second failure for a turn that already resolved", () => {
      const state = run(
        initialChatState,
        { type: "submit", id: "q1", content: "Q1" },
        { type: "fail", epoch: 0, turnId: "q1", code: "busy" },
      );
      const next = chatReducer(state, {
        type: "fail",
        epoch: 0,
        turnId: "q1",
        code: "timeout",
      });
      expect(next.turns[0]?.errorCode).toBe("busy");
    });
  });

  it("records a vote without touching anything else", () => {
    const state = run(
      initialChatState,
      { type: "submit", id: "q1", content: "Q1" },
      { type: "succeed", epoch: 0, turnId: "q1", answerId: "a1", answer: "A1" },
    );
    const next = chatReducer(state, { type: "vote", turnId: "a1", vote: "up" });
    expect(next.turns[1]?.vote).toBe("up");
    expect(next.turns[0]).toEqual(state.turns[0]);
  });

  it("carries sources, deep link, mode and suggestions onto the answer", () => {
    const next = run(
      initialChatState,
      { type: "submit", id: "q1", content: "Q1" },
      {
        type: "succeed",
        epoch: 0,
        turnId: "q1",
        answerId: "a1",
        answer: "A1",
        sources: [{ screen: "Class Routine", lastUpdated: "2026-11-26T00:00:00Z" }],
        deepLink: "/student",
        mode: "campus",
        suggestions: ["আজকের ক্লাস আপডেট"],
      },
    );
    expect(next.turns[1]).toMatchObject({
      sources: [{ screen: "Class Routine", lastUpdated: "2026-11-26T00:00:00Z" }],
      deepLink: "/student",
      mode: "campus",
      suggestions: ["আজকের ক্লাস আপডেট"],
    });
  });
});

describe("isRetryable", () => {
  it("is true only for terminal failure statuses", () => {
    expect(isRetryable("failed")).toBe(true);
    expect(isRetryable("cancelled")).toBe(true);
    expect(isRetryable("timeout")).toBe(true);
    expect(isRetryable("pending")).toBe(false);
    expect(isRetryable("sent")).toBe(false);
    expect(isRetryable(undefined)).toBe(false);
  });
});

describe("feedback on an answer", () => {
  const answeredState = (): ChatState =>
    run(
      initialChatState,
      { type: "submit", id: "q1", content: "আজকের রুটিন কী?" },
      {
        type: "succeed",
        epoch: 0,
        turnId: "q1",
        answerId: "a1",
        answer: "আজ ৩টা ক্লাস আছে।",
        requestId: "req12345",
      },
    );

  // The request id was dropped on success, so a report could not be traced to the
  // server log line that produced the answer.
  it("carries the request id onto the answer", () => {
    expect(answeredState().turns[1]?.requestId).toBe("req12345");
  });

  // A report quoted only "Wrong answer" — nothing said which answer was wrong.
  it("carries the question onto the answer so a report can quote both sides", () => {
    const answer = answeredState().turns[1];
    expect(answer?.question).toBe("আজকের রুটিন কী?");
    expect(answer?.content).toBe("আজ ৩টা ক্লাস আছে।");
  });

  it("leaves the request id and question unset when the server sends none", () => {
    const next = run(
      initialChatState,
      { type: "submit", id: "q1", content: "Q" },
      { type: "succeed", epoch: 0, turnId: "q1", answerId: "a1", answer: "A" },
    );
    expect(next.turns[1]?.requestId).toBeUndefined();
    expect(next.turns[1]?.question).toBe("Q");
  });

  // Reporting must not erase a vote cast on the same answer, and a vote must not
  // imply a report — they are separate columns for exactly this reason.
  it("keeps a vote and a report independent", () => {
    const next = run(
      answeredState(),
      { type: "vote", turnId: "a1", vote: "up" },
      { type: "report", turnId: "a1", reason: "ভুল রুম" },
    );
    expect(next.turns[1]).toMatchObject({
      vote: "up",
      reported: true,
      reportReason: "ভুল রুম",
    });
  });

  it("records a report with no reason as reported with an empty reason", () => {
    const next = chatReducer(answeredState(), { type: "report", turnId: "a1", reason: "" });
    expect(next.turns[1]).toMatchObject({ reported: true, reportReason: "" });
    expect(next.turns[1]?.vote).toBeUndefined();
  });

  it("is a no-op when reporting an unknown turn", () => {
    const state = answeredState();
    expect(chatReducer(state, { type: "report", turnId: "nope", reason: "x" })).toBe(state);
  });

  it("never mutates the input state when recording a report", () => {
    const state = answeredState();
    const snapshot = JSON.stringify(state);
    chatReducer(state, { type: "report", turnId: "a1", reason: "x" });
    expect(JSON.stringify(state)).toBe(snapshot);
  });
});
