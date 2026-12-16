import { useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  Bot,
  Copy,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  WifiOff,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { useConnectivity } from "@/hooks/use-connectivity";
import { submitAiFeedback } from "@/lib/repo/feedback";
import { supabase } from "@/integrations/supabase/client";
import { OPEN_AI_EVENT } from "@/lib/shell-events";
import { safeDeepLink } from "../../../supabase/functions/campus-ai/shared";
import {
  completedPairs,
  normalizeMessages,
} from "../../../supabase/functions/_shared/chat-history";
import {
  chatReducer,
  initialChatState,
  isRetryable,
  type ChatErrorCode,
  type ChatMode,
  type Source,
  type Turn,
} from "../../../supabase/functions/_shared/chat-turns";
import { chatErrorMessage, codeFromHttp, isWorthRetrying } from "@/lib/chat-errors";

const SUGGESTIONS = ["আজকের রুটিন কী?", "কালের ক্লাস আপডেট?", "নোটিশ দেখাও", "শপে কী আছে?"];
const API_URL = import.meta.env["VITE_SUPABASE_URL"] as string | undefined;
const ANON_KEY = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
const AI_ENABLED = import.meta.env["VITE_AI_ENABLED"] !== "false";
const CLIENT_TIMEOUT_MS = 35000; // longer than the server's 18s per-provider budget
const SLOW_AFTER_MS = 8000;
const MAX_INPUT = 1000;
/** Only surface the character counter once it is about to matter. */
const COUNTER_AT = 800;

let turnSeq = 0;
const newTurnId = () => `t${++turnSeq}`;

const MODE_LABEL: Record<ChatMode, string> = {
  campus: "Campus data / ক্যাম্পাস ডেটা",
  general: "General AI / সাধারণ AI",
  mixed: "Campus + General / দুটোই",
};

const GREETING =
  "হ্যালো! আমি তোমার ক্যাম্পাস বন্ধু। রুটিন, ক্লাস আপডেট, শিক্ষক, রুম, নোটিশ বা শপ — যেকোনো বিষয়ে জিজ্ঞাসা করো, " +
  "কিংবা শুধু হাই বলো। / Hey! I'm your campus buddy. Ask me about your routine, class updates, " +
  "teachers, rooms, notices or the shop — or just say hi.";

/** Source dates arrive as ISO strings; render them the way the rest of the app speaks. */
function formatSourceDate(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("bn-BD", { dateStyle: "medium" }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function renderInline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**"))
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`"))
      return (
        <code key={i} className="rounded bg-muted px-1 font-mono text-[10px]">
          {part.slice(1, -1)}
        </code>
      );
    return part;
  });
}

/** Plain-text-safe renderer: no raw HTML, math characters stay literal. */
function renderSafe(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  text.split(/```/).forEach((block, bi) => {
    if (bi % 2 === 1) {
      nodes.push(
        <pre
          key={`code-${bi}`}
          className="my-1 overflow-x-auto rounded-lg bg-muted p-2 font-mono text-[10px]"
        >
          <code>{block.trim()}</code>
        </pre>,
      );
      return;
    }
    const list: string[] = [];
    const flush = () => {
      if (!list.length) return;
      nodes.push(
        <ul key={`list-${bi}-${nodes.length}`} className="my-1 list-disc pl-4">
          {list.map((item, j) => (
            <li key={j}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      list.length = 0;
    };
    block.split("\n").forEach((line, li) => {
      const match = line.match(/^\s*[-*]\s+(.*)$/);
      if (match) {
        list.push(match[1] ?? "");
        return;
      }
      flush();
      if (!line.trim()) return;
      nodes.push(<p key={`p-${bi}-${li}`}>{renderInline(line)}</p>);
    });
    flush();
  });
  return nodes;
}

/** The single "waiting" affordance. Used instead of a second indicator on the user turn. */
function Thinking({ slow }: { slow: boolean }) {
  return (
    <div className="flex justify-start" role="status">
      <div className="flex items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2">
        <Bot className="size-3.5 shrink-0 text-emerald" />
        <span className="text-[11px] text-muted-foreground">
          {slow ? "একটু সময় লাগছে… / Taking a little longer…" : "চিন্তা করছি… / Thinking…"}
        </span>
        <span className="flex gap-1" aria-hidden="true">
          <span className="size-1 animate-pulse rounded-full bg-muted-foreground" />
          <span className="size-1 animate-pulse rounded-full bg-muted-foreground [animation-delay:150ms]" />
          <span className="size-1 animate-pulse rounded-full bg-muted-foreground [animation-delay:300ms]" />
        </span>
      </div>
    </div>
  );
}

/**
 * Where the sheet has to sit while the soft keyboard is up, in CSS px.
 *
 * Vaul's own `repositionInputs` is switched off. It derives the keyboard height
 * from `window.innerHeight - visualViewport.height` and ignores
 * `visualViewport.offsetTop`, so as soon as the browser pans the visual viewport
 * to reveal the focused input it leaves the sheet's top edge above the visible
 * region — header gone — and its bottom edge in the middle of the screen.
 */
function useKeyboardFrame(): { bottom: number; height: number } | null {
  const [frame, setFrame] = useState<{ bottom: number; height: number } | null>(null);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const visible = viewport.height;
      // The URL bar collapsing on scroll also shrinks the visual viewport, so a small
      // threshold keeps that from reading as a keyboard. A browser that shrinks the
      // layout viewport instead already keeps `bottom: 0` clear of the keyboard.
      if (window.innerHeight - visible < 100) {
        setFrame(null);
        return;
      }
      const next = {
        bottom: Math.max(0, window.innerHeight - viewport.offsetTop - visible),
        height: visible,
      };
      // The visual viewport fires a scroll event per frame while the browser pans, and a
      // fresh object each time would re-run the scroll-to-end effect on every one of them.
      setFrame((prev) =>
        prev && prev.bottom === next.bottom && prev.height === next.height ? prev : next,
      );
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  return frame;
}

export function AskCampusAi({ instituteId }: { instituteId: string }) {
  const { user } = useAuth();
  const { online } = useConnectivity();
  const [open, setOpen] = useState(false);
  const [state, dispatch] = useReducer(chatReducer, initialChatState);
  const [input, setInput] = useState("");
  const [slow, setSlow] = useState(false);
  const [reporting, setReporting] = useState<string | null>(null);
  const [reportText, setReportText] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const timerRef = useRef<number | null>(null);
  const slowTimerRef = useRef<number | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  // Whether the transcript should keep following new messages. Reading back through
  // history sets this false so an incoming answer does not yank the view to the bottom.
  const stickRef = useRef(true);
  // Why the in-flight request was aborted — the catch block needs this to pick the
  // right terminal status instead of leaving the turn pending forever.
  const abortReasonRef = useRef<ChatErrorCode | null>(null);
  // `busy` comes from the reducer, so it is still false for every caller that runs
  // before React re-renders. A double-tap on Send submits twice in one tick and both
  // calls saw `busy === false`, sending two requests and charging two questions.
  // This ref flips synchronously, so the second call is refused immediately.
  const flyingRef = useRef(false);

  const { turns, busy, notice, epoch } = state;
  const keyboardFrame = useKeyboardFrame();

  useEffect(() => {
    if (stickRef.current) endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, busy]);

  // The keyboard shrinking the drawer is a resize the transcript does not otherwise
  // see, so without this the newest answer ends up under the composer.
  useEffect(() => {
    if (keyboardFrame) endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [keyboardFrame]);

  // The shell's bottom bar is what opens the drawer, so the drawer has to listen
  // rather than own a button.
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_AI_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_AI_EVENT, onOpen);
  }, []);

  useEffect(
    () => () => {
      abortRef.current?.abort();
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (slowTimerRef.current) window.clearTimeout(slowTimerRef.current);
    },
    [],
  );

  if (!AI_ENABLED || !user) return null;

  function stopRequest() {
    abortRef.current?.abort();
    abortRef.current = null;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    if (slowTimerRef.current) window.clearTimeout(slowTimerRef.current);
    slowTimerRef.current = null;
    setSlow(false);
  }

  /** A new question always re-pins the view to the bottom, even after scrolling up. */
  function followNewMessages() {
    stickRef.current = true;
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }

  function onLogScroll() {
    const el = logRef.current;
    if (!el) return;
    stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  async function ask(question: string, retryTurnId?: string) {
    const text = question.trim();
    if (!text || busy || flyingRef.current) return;
    // Offline is already explained by the banner below the transcript. Announcing it
    // again here just printed the same sentence twice.
    if (!online) return;

    const turnId = newTurnId();
    const startEpoch = epoch;
    if (retryTurnId) dispatch({ type: "retry", id: turnId, turnId: retryTurnId });
    else dispatch({ type: "submit", id: turnId, content: text });
    followNewMessages();

    // History is built from the turns preceding this one. `completedPairs` skips any
    // user turn that is not `sent`, so a retried (failed) turn and its stale answer are
    // both excluded while later completed pairs survive.
    const history = normalizeMessages(completedPairs(turns), 8).map((m) => ({
      role: m.role,
      content: m.content,
    }));
    const messages = [...history, { role: "user", content: text }];

    setInput("");
    abortReasonRef.current = null;
    const controller = new AbortController();
    abortRef.current = controller;
    timerRef.current = window.setTimeout(() => {
      abortReasonRef.current = "timeout";
      controller.abort();
    }, CLIENT_TIMEOUT_MS);
    // A silent 35s wait reads as a hang. Say so before the student gives up and closes.
    slowTimerRef.current = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);

    // Set immediately before `try` so the `finally` below always releases it — setting
    // it any earlier would wedge the dialog if anything above threw.
    flyingRef.current = true;

    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token || !API_URL || !ANON_KEY) throw new Error("configuration");
      const response = await fetch(`${API_URL}/functions/v1/campus-ai`, {
        method: "POST",
        signal: controller.signal,
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ messages }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const code = codeFromHttp(response.status, payload?.error?.code);
        const requestId = String(payload?.error?.request_id ?? "").slice(0, 8);
        // The failure is rendered on the turn itself, so no separate notice: two copies
        // of the same sentence, one red banner apart, only adds noise.
        dispatch({ type: "fail", epoch: startEpoch, turnId, code, requestId });
        return;
      }
      const answer = String(payload.answer ?? "").trim();
      if (!answer) {
        const requestId = String(payload.requestId ?? "").slice(0, 8);
        dispatch({ type: "fail", epoch: startEpoch, turnId, code: "busy", requestId });
        return;
      }
      const mode = ["campus", "general", "mixed"].includes(payload.mode)
        ? (payload.mode as ChatMode)
        : undefined;
      const suggestions = Array.isArray(payload.suggestions)
        ? (payload.suggestions as unknown[]).map((s) => String(s)).slice(0, 3)
        : undefined;
      dispatch({
        type: "succeed",
        epoch: startEpoch,
        turnId,
        answerId: newTurnId(),
        answer,
        requestId: String(payload.requestId ?? "").slice(0, 8),
        sources: Array.isArray(payload.sources) ? (payload.sources as Source[]) : undefined,
        deepLink: safeDeepLink(payload.deepLink),
        mode,
        suggestions,
      });
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        // A user cancel already dispatched `cancel`; a timeout still needs a terminal
        // status, and an unmount abort needs nothing at all.
        const code = abortReasonRef.current;
        if (code) dispatch({ type: "fail", epoch: startEpoch, turnId, code });
        return;
      }
      const code: ChatErrorCode = online ? "generic" : "offline";
      dispatch({ type: "fail", epoch: startEpoch, turnId, code });
      // The question is NOT put back in the input: it is still on screen as the failed
      // turn with its own Retry button, and the field stays draftable while a request is
      // in flight — restoring it here overwrote whatever the student typed during the wait.
    } finally {
      flyingRef.current = false;
      if (abortRef.current === controller) abortRef.current = null;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = null;
      if (slowTimerRef.current) window.clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
      abortReasonRef.current = null;
      setSlow(false);
    }
  }

  function cancel() {
    const pending = turns.find((t) => t.role === "user" && t.status === "pending");
    stopRequest();
    if (pending) dispatch({ type: "cancel", turnId: pending.id });
  }

  function clearChat() {
    stopRequest();
    dispatch({ type: "clear" });
    setReporting(null);
    followNewMessages();
  }

  async function sendFeedback(turn: Turn, vote: "up" | "down") {
    // Tapping the thumb the student already chose is a no-op. The row is unique per
    // answer anyway, so re-sending would only burn a request to write the same value.
    if (turn.vote === vote) return;
    try {
      await submitAiFeedback(user?.id ?? "", instituteId, {
        answerId: turn.id,
        vote,
        reported: false,
        reason: "",
        question: turn.question ?? "",
        answer: turn.content,
        requestId: turn.requestId ?? "",
      });
      // Dispatched only after the write succeeded. Painting the thumb first showed a
      // confirmed vote that did not exist whenever the insert failed.
      dispatch({ type: "vote", turnId: turn.id, vote });
      toast.success("মতামত পাঠানো হয়েছে / Feedback sent");
    } catch {
      toast.error("মতামত পাঠানো যায়নি / Could not send feedback");
    }
  }

  /** A report keeps the student's own words and survives a failed send. */
  async function sendReport(turn: Turn, reason: string) {
    try {
      await submitAiFeedback(user?.id ?? "", instituteId, {
        answerId: turn.id,
        // Null leaves any existing vote alone — reporting must not clear the thumb.
        vote: null,
        reported: true,
        reason: reason.trim(),
        question: turn.question ?? "",
        answer: turn.content,
        requestId: turn.requestId ?? "",
      });
      dispatch({ type: "report", turnId: turn.id, reason: reason.trim() });
      setReporting(null);
      setReportText("");
      toast.success("রিপোর্ট পাঠানো হয়েছে / Report sent");
    } catch {
      // The box stays open with the text intact so a retry does not mean retyping.
      toast.error("রিপোর্ট পাঠানো যায়নি / Could not send report");
    }
  }

  const lastAnswer = [...turns].reverse().find((t) => t.role === "assistant");
  const followUps = lastAnswer?.suggestions ?? [];
  const showCounter = input.length >= COUNTER_AT;

  return (
    <>
      {/* Phones reach the AI from the bottom bar, so the floating button would be a
          second control for the same thing. Tablet and desktop have no bottom bar. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-disabled={!online}
        aria-label={online ? "Ask Campus AI" : "Ask Campus AI — offline, tap to see why"}
        title={online ? "Ask Campus AI" : "Offline — AI unavailable"}
        className={`fixed bottom-6 right-6 z-30 hidden items-center gap-2 rounded-full bg-primary px-4 py-3 text-xs font-bold text-primary-foreground shadow-[var(--shadow-float)] transition-transform active:scale-95 aria-disabled:opacity-60 sm:flex${
          open ? " sm:hidden" : ""
        }`}
      >
        {online ? <Sparkles className="size-4" /> : <Bot className="size-4" />} Ask AI
      </button>

      <Drawer
        open={open}
        // A swipe, Escape or a tap outside while a request is in flight would otherwise
        // translate the drawer away and leave it stuck there, because the state below
        // refuses to close. Vaul's own switch keeps the drawer where it is.
        dismissible={!busy}
        // The sheet frames itself against the visual viewport below. Vaul's own
        // repositioning measures the keyboard from `window.innerHeight` and ignores
        // `visualViewport.offsetTop`, so it pushes the sheet out of the visible
        // region as soon as the browser pans to reveal the focused input.
        repositionInputs={false}
        onOpenChange={(next) => {
          // Closing mid-request would strand the answer in a drawer the user cannot see.
          if (!next && busy) return;
          setOpen(next);
        }}
      >
        <DrawerContent
          className="h-[88dvh] gap-0 rounded-t-3xl border-t p-0 sm:mx-auto sm:h-[min(40rem,88dvh)] sm:w-[28rem]"
          // With vaul's repositioning off, this is the only writer of the sheet's box.
          // The sheet sits on the floor of the *visible* region rather than the layout
          // viewport, and gives up the height the keyboard took, so the header stays on
          // screen and the composer stays directly above the keyboard.
          style={
            keyboardFrame
              ? { bottom: keyboardFrame.bottom, height: keyboardFrame.height }
              : undefined
          }
        >
          {/* `flex` overrides the `grid` the base header ships with. */}
          <DrawerHeader className="flex flex-row items-center justify-between border-b border-border px-4 py-3 text-left">
            <DrawerTitle className="flex items-center gap-2 text-sm">
              <Sparkles className="size-4 text-emerald" /> Ask Campus AI / ক্যাম্পাস এআই
            </DrawerTitle>
            {/* Radix warns when a dialog has no description; this one is carried by the
              disclaimer already rendered at the top of the transcript. */}
            <DrawerDescription className="sr-only">
              Ask about your routine, class updates, teachers, rooms, notices or the shop.
            </DrawerDescription>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                aria-label="Clear chat"
                disabled={turns.length === 0 && !notice}
                onClick={clearChat}
              >
                <RotateCcw />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close chat"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                <X />
              </Button>
            </div>
          </DrawerHeader>

          <div
            ref={logRef}
            onScroll={onLogScroll}
            role="log"
            aria-live="polite"
            aria-relevant="additions text"
            aria-label="Conversation"
            className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3"
          >
            <p className="rounded-xl bg-primary-soft p-2.5 text-[10px] text-primary">
              Campus answers come from Campus Path data. General answers can be wrong — verify
              important things. / ক্যাম্পাসের উত্তর Campus Path ডাটা থেকে আসে। সাধারণ উত্তরে ভুল থাকতে
              পারে, গুরুত্বপূর্ণ তথ্য যাচাই করুন।
            </p>
            {turns.length === 0 && (
              <>
                <div className="flex justify-start">
                  <div className="max-w-[88%] rounded-2xl border border-border bg-card px-3 py-2 text-xs leading-relaxed">
                    {GREETING}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busy || !online}
                      onClick={() => void ask(s)}
                      className="rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-semibold text-muted-foreground hover:border-emerald hover:text-emerald disabled:opacity-50"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </>
            )}
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex flex-col gap-1 ${
                  turn.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3 py-2 text-xs ${
                    turn.role === "user"
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-card"
                  }`}
                >
                  {turn.role === "assistant" ? (
                    <>
                      {turn.mode && (
                        <span className="mb-1 inline-block rounded-full bg-primary-soft px-2 py-0.5 text-[9px] font-bold text-primary">
                          {MODE_LABEL[turn.mode]}
                        </span>
                      )}
                      {/* break-words: a long room code or URL must wrap, not push the
                          bubble past the dialog edge. */}
                      <div className="space-y-1 break-words leading-relaxed">
                        {renderSafe(turn.content)}
                      </div>
                      {turn.sources && turn.sources.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {turn.sources.map((s, j) => {
                            const date = formatSourceDate(s.lastUpdated);
                            return (
                              <span
                                key={j}
                                className="rounded-full bg-muted px-2 py-0.5 text-[9px] text-muted-foreground"
                              >
                                {s.screen}
                                {date ? ` · ${date}` : ""}
                              </span>
                            );
                          })}
                        </div>
                      )}
                      {turn.deepLink && (
                        <Link
                          to={turn.deepLink as never}
                          className="mt-2 inline-block text-[10px] font-bold text-primary underline"
                        >
                          Open in Campus Path / অ্যাপে খুলুন →
                        </Link>
                      )}
                      <div className="mt-2 flex items-center gap-2 border-t border-border pt-2">
                        <button
                          type="button"
                          aria-label="Helpful answer"
                          aria-pressed={turn.vote === "up"}
                          onClick={() => void sendFeedback(turn, "up")}
                        >
                          <ThumbsUp
                            className={`size-3.5 ${turn.vote === "up" ? "text-emerald" : "text-muted-foreground"}`}
                          />
                        </button>
                        <button
                          type="button"
                          aria-label="Not helpful"
                          aria-pressed={turn.vote === "down"}
                          onClick={() => void sendFeedback(turn, "down")}
                        >
                          <ThumbsDown
                            className={`size-3.5 ${turn.vote === "down" ? "text-destructive" : "text-muted-foreground"}`}
                          />
                        </button>
                        <button
                          type="button"
                          aria-label="Copy answer"
                          className="flex items-center gap-1 text-[9px] text-muted-foreground underline"
                          onClick={() => {
                            // Without a catch this rejects unhandled on insecure origins
                            // and in WebViews that deny clipboard access.
                            void navigator.clipboard
                              ?.writeText(turn.content)
                              .then(() => toast.success("Copied / কপি হয়েছে"))
                              .catch(() => toast.error("কপি করা যায়নি / Could not copy"));
                          }}
                        >
                          <Copy className="size-3" /> Copy
                        </button>
                        <button
                          type="button"
                          aria-label="Report this answer"
                          className={`text-[9px] underline ${
                            turn.reported ? "text-destructive" : "text-muted-foreground"
                          }`}
                          onClick={() => {
                            // Opening a second report must not wipe the first one's text.
                            if (reporting !== turn.id) setReportText(turn.reportReason ?? "");
                            setReporting(turn.id);
                          }}
                        >
                          {turn.reported ? "Reported ✓ / জানানো হয়েছে" : "Report / জানান"}
                        </button>
                      </div>
                      {reporting === turn.id && (
                        <div className="mt-2 space-y-1">
                          <textarea
                            value={reportText}
                            onChange={(e) => setReportText(e.target.value)}
                            rows={2}
                            maxLength={1000}
                            aria-label="Report reason"
                            placeholder="কী ভুল ছিল?"
                            className="w-full rounded-lg border border-input bg-background p-2 text-[11px]"
                          />
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              aria-label="Send report"
                              onClick={() => void sendReport(turn, reportText)}
                            >
                              Send / পাঠান
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label="Cancel report"
                              onClick={() => {
                                setReporting(null);
                                setReportText("");
                              }}
                            >
                              Cancel / বাতিল
                            </Button>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="whitespace-pre-wrap break-words">{turn.content}</p>
                  )}
                </div>

                {/* The failure sits OUTSIDE the bubble on purpose: inside it the text was
                    destructive-red on the primary navy, about 2.1:1 — unreadable. */}
                {turn.role === "user" && isRetryable(turn.status) && (
                  <div className="flex max-w-[88%] flex-col items-end gap-1">
                    <p className="text-right text-[10px] text-destructive">
                      {chatErrorMessage(turn.errorCode ?? "generic", turn.requestId)}
                    </p>
                    {isWorthRetrying(turn.errorCode) ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void ask(turn.content, turn.id)}
                        className="flex items-center gap-1 text-[10px] font-bold text-primary underline disabled:opacity-50"
                      >
                        <RotateCcw className="size-3" /> Retry / আবার চেষ্টা
                      </button>
                    ) : (
                      turn.errorCode === "unauthenticated" && (
                        <Link to="/auth" className="text-[10px] font-bold text-primary underline">
                          Sign in again / আবার লগইন করুন →
                        </Link>
                      )
                    )}
                  </div>
                )}
              </div>
            ))}
            {busy && <Thinking slow={slow} />}
            {notice && <p className="text-[11px] text-destructive">{notice}</p>}
            {!online && (
              <p className="flex items-center gap-2 rounded-xl bg-muted p-2 text-[11px] text-muted-foreground">
                <WifiOff className="size-3.5 shrink-0" />
                {chatErrorMessage("offline")}
              </p>
            )}
            {!busy && followUps.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {followUps.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={!online}
                    onClick={() => void ask(s)}
                    className="rounded-full border border-border bg-card px-3 py-1.5 text-[11px] font-semibold text-muted-foreground hover:border-emerald hover:text-emerald disabled:opacity-50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            // The home indicator sits under the composer once the drawer reaches the
            // bottom of the screen, so the padding has to clear it.
            className="flex shrink-0 items-end gap-2 border-t border-border p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
            }}
          >
            <div className="min-w-0 flex-1">
              <Input
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, MAX_INPUT))}
                maxLength={MAX_INPUT}
                autoFocus
                // Only offline disables it. While a request is in flight the student can
                // still draft the next question — the Send button is what waits.
                disabled={!online}
                placeholder="প্রশ্ন লিখুন / Ask a question…"
                aria-label="AI question"
                className="h-11 w-full rounded-xl"
              />
              {showCounter && (
                <p className="mt-0.5 text-right text-[9px] text-muted-foreground">
                  {input.length}/{MAX_INPUT}
                </p>
              )}
            </div>
            {busy ? (
              <Button type="button" variant="outline" aria-label="Cancel" onClick={cancel}>
                <Square /> Cancel
              </Button>
            ) : (
              <Button
                type="submit"
                size="icon"
                aria-label="Send"
                className="size-11 shrink-0 rounded-xl"
                disabled={!online || !input.trim()}
              >
                <Send />
              </Button>
            )}
          </form>
        </DrawerContent>
      </Drawer>
    </>
  );
}
