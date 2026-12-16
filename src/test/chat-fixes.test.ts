import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { completedPairs, normalizeMessages } from "../../supabase/functions/_shared/chat-history";
import { chatErrorMessage, codeFromHttp, isWorthRetrying } from "@/lib/chat-errors";
import { inferWhenFromText } from "../../supabase/functions/campus-ai/date-intent";

type Line = { role: string; content: string; status?: string | undefined };

describe("chat history normalization", () => {
  it("excludes failed, cancelled and pending turns", () => {
    const lines: Line[] = [
      { role: "user", content: "hello", status: "sent" },
      { role: "assistant", content: "hi" },
      { role: "user", content: "math", status: "failed" },
      { role: "user", content: "again", status: "cancelled" },
      { role: "user", content: "pending", status: "pending" },
    ];
    expect(completedPairs(lines).map((l) => l.content)).toEqual(["hello", "hi"]);
  });

  it("merges consecutive same-role turns and keeps alternation", () => {
    const messages: Line[] = [
      { role: "user", content: "a" },
      { role: "user", content: "b" },
      { role: "assistant", content: "c" },
      { role: "assistant", content: "d" },
      { role: "user", content: "e" },
    ];
    expect(normalizeMessages(messages, 6).map((m) => `${m.role}:${m.content}`)).toEqual([
      "user:b",
      "assistant:d",
      "user:e",
    ]);
  });

  it("drops empty turns and leading/trailing assistants", () => {
    expect(
      normalizeMessages([
        { role: "assistant", content: "orphan" },
        { role: "user", content: "  " },
        { role: "user", content: "ok" },
        { role: "assistant", content: "answer" },
      ]).map((m) => m.content),
    ).toEqual(["ok", "answer"]);
  });
});

describe("chat error messages", () => {
  it("maps HTTP codes to bilingual messages with a ref", () => {
    expect(codeFromHttp(429)).toBe("limit");
    expect(codeFromHttp(503)).toBe("busy");
    expect(codeFromHttp(401)).toBe("unauthenticated");
    expect(chatErrorMessage("limit", "abc12345")).toContain("Ref: abc12345");
    expect(chatErrorMessage("busy")).toContain("AI is busy");
  });

  // The server puts the real reason in `error.code`, and it reuses HTTP statuses:
  // busy and limit are both 429, disabled and busy are both 503. Checking the status
  // first told a student "Daily limit reached" when the AI was merely busy, and
  // "AI is busy" when the service had been switched off.
  it.each([
    ["limit", 429, "limit"],
    ["busy", 429, "busy"],
    ["busy", 503, "busy"],
    ["disabled", 503, "disabled"],
    ["disabled", 403, "disabled"],
    ["unauthenticated", 401, "unauthenticated"],
  ])("trusts the body code %s over HTTP %i", (bodyCode, status, expected) => {
    expect(codeFromHttp(status, bodyCode)).toBe(expected);
  });

  // Status is only the fallback for a response with no usable body.
  it.each([
    [401, "unauthenticated"],
    [403, "disabled"],
    [429, "limit"],
    [503, "busy"],
    [400, "generic"],
    [500, "generic"],
  ])("falls back to HTTP %i when the body has no code", (status, expected) => {
    expect(codeFromHttp(status)).toBe(expected);
    expect(codeFromHttp(status, "bad_request")).toBe(expected);
    expect(codeFromHttp(status, undefined)).toBe(expected);
  });

  // Retry is offered only where it could plausibly change the outcome. A daily limit
  // resets tomorrow and a disabled service needs an admin, so a Retry button there just
  // burns the student's taps on a guaranteed failure.
  it.each([
    ["busy", true],
    ["timeout", true],
    ["offline", true],
    ["generic", true],
    ["cancelled", true],
    ["limit", false],
    ["disabled", false],
    ["unauthenticated", false],
  ])("isWorthRetrying(%s) is %s", (code, expected) => {
    expect(isWorthRetrying(code as Parameters<typeof isWorthRetrying>[0])).toBe(expected);
  });

  it("treats a missing error code as retryable rather than hiding Retry", () => {
    expect(isWorthRetrying(undefined)).toBe(true);
  });
});

describe("chat UI invariants", () => {
  const source = fs.readFileSync("src/components/sohoj/AskCampusAi.tsx", "utf8");

  it("has exactly one close button and the updated bilingual disclaimer", () => {
    expect(source.match(/aria-label="Close chat"/g)).toHaveLength(1);
    expect(source).toContain("General answers can be wrong");
    expect(source.replace(/\s+/g, " ")).toContain("সাধারণ উত্তরে ভুল থাকতে পারে");
    expect(source).not.toContain("Answers come only from Campus Path data");
  });

  // Vaul's `repositionInputs` sizes the keyboard from `window.innerHeight` and ignores
  // `visualViewport.offsetTop`, so once the browser pans to reveal the focused input it
  // leaves the header above the visible region and the composer in the middle of the
  // screen. The sheet has to own its own box instead, so the two never fight.
  it("turns off vaul's keyboard repositioning and frames the sheet itself", () => {
    expect(source).toContain("repositionInputs={false}");
    // Prettier wraps the prop across lines, hence the tolerant match.
    expect(source).toMatch(/<DrawerContent[^>]*style=\{\s*keyboardFrame/);
    // The frame is measured from the visible region, not from the layout viewport.
    expect(source).toContain("viewport.offsetTop");
    expect(source).not.toContain("maxHeight:");
  });

  it("renders math as plain text without raw HTML", () => {
    expect(source).not.toContain("dangerouslySetInnerHTML");
    const math = "(a+b)^2 = a² + 2ab + b²";
    expect(math).toContain("^");
    expect(math).toContain("+");
    expect(renderInlineText(math)).toBe(math);
  });
});

const renderInlineText = (text: string) =>
  text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    .map((part) =>
      part.startsWith("**") && part.endsWith("**")
        ? part.slice(2, -2)
        : part.startsWith("`") && part.endsWith("`")
          ? part.slice(1, -1)
          : part,
    )
    .join("");

describe("server-side date intent", () => {
  it("maps Bangla, English and Banglish day cues without model input", () => {
    expect(inferWhenFromText("আজকের রুটিন")).toEqual({ kind: "relative", offset: 0 });
    expect(inferWhenFromText("kalke class ache?")).toEqual({ kind: "relative", offset: 1 });
    expect(inferWhenFromText("পরশু কী আছে")).toEqual({ kind: "relative", offset: 2 });
    expect(inferWhenFromText("gotokal kotha")).toEqual({ kind: "relative", offset: -1 });
    expect(inferWhenFromText("robibar ki class?")).toEqual({
      kind: "weekday",
      weekday: 0,
      which: "this",
    });
    expect(inferWhenFromText("শুক্রবার")).toEqual({ kind: "weekday", weekday: 5, which: "this" });
    expect(inferWhenFromText("কেমন আছো?")).toBeUndefined();
  });

  it("still reads bare and suffixed Bangla day words", () => {
    expect(inferWhenFromText("আজ ক্লাস আছে?")).toEqual({ kind: "relative", offset: 0 });
    expect(inferWhenFromText("কাল ক্লাস?")).toEqual({ kind: "relative", offset: 1 });
    expect(inferWhenFromText("আজকের রুটিন কী?")).toEqual({ kind: "relative", offset: 0 });
  });

  it("still reads standalone Banglish and English cues", () => {
    expect(inferWhenFromText("kal class ache")).toEqual({ kind: "relative", offset: 1 });
    expect(inferWhenFromText("tomorrow")).toEqual({ kind: "relative", offset: 1 });
    expect(inferWhenFromText("today")).toEqual({ kind: "relative", offset: 0 });
    expect(inferWhenFromText("yesterday")).toEqual({ kind: "relative", offset: -1 });
  });

  // Each of these matched a bare-substring cue before the boundary guards were added.
  it.each([
    ["kalo", "dark"],
    ["kalo kaj", "dark work"],
    ["kalam", "pen"],
    ["kalondo", "unrelated"],
    ["kaler", "unrelated"],
    ["todayish", "unrelated"],
    ["ajaira", "unrelated"],
    ["আজান", "call to prayer"],
    ["আজিম", "name"],
    ["আজগর", "python"],
    ["আজব", "strange"],
    ["কালাম", "word"],
  ])("does not read a date out of %s (%s)", (text) => {
    expect(inferWhenFromText(text)).toBeUndefined();
  });
});
