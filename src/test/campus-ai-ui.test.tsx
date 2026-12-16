import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OPEN_AI_EVENT } from "@/lib/shell-events";

const online = { value: true };
const getSession = vi.fn();

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({ user: { id: "u1", email: "s@example.com" }, loading: false }),
}));
vi.mock("@/hooks/use-connectivity", () => ({
  useConnectivity: () => ({ online: online.value }),
}));
const submitAiFeedback = vi.fn();

vi.mock("@/lib/repo/feedback", () => ({
  submitAiFeedback: (...args: unknown[]) => submitAiFeedback(...args),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: () => getSession() } },
}));
vi.mock("@tanstack/react-router", async (orig) => {
  const actual = await orig<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ children, ...props }: { children?: unknown; to?: string }) => (
      <a href={props.to ?? "#"}>{children as never}</a>
    ),
  };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const { AskCampusAi } = await import("@/components/sohoj/AskCampusAi");

const ANSWER = {
  requestId: "req12345",
  answer: "আজ ৩টা ক্লাস আছে।",
  mode: "campus",
  sources: [{ screen: "Class Routine", lastUpdated: "2026-11-26T03:00:00Z" }],
  suggestions: ["পরবর্তী ক্লাস কখন?"],
};

/** Resolve the fetch only when the test asks, so a request can be held in flight. */
function deferredFetch() {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      await gate;
      return { ok: true, json: async () => ANSWER } as unknown as Response;
    }),
  );
  return { release };
}

/** A fetch that only ever rejects with AbortError once the caller aborts. */
function abortableFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_url: string, init?: { signal?: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          });
        }),
    ),
  );
}

/** A fetch that answers immediately with an error response. */
function failingFetch(status: number, code: string, requestId = "deadbeef") {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: false,
      status,
      json: async () => ({ error: { code, request_id: requestId } }),
    })) as unknown as typeof fetch,
  );
}

/**
 * Opens the drawer the way the app does: the phone tab and the desktop top-bar button
 * both dispatch OPEN_AI_EVENT, and the drawer listens for it. There is no launcher
 * inside this component to click any more.
 */
const openDialog = () => act(() => void window.dispatchEvent(new Event(OPEN_AI_EVENT)));

const ask = (text: string) => {
  fireEvent.change(screen.getByLabelText("AI question"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
};

/** Every occurrence, so "shown exactly once" is a real assertion rather than a first match. */
const count = (pattern: RegExp) => screen.queryAllByText(pattern).length;

beforeEach(() => {
  online.value = true;
  getSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
  submitAiFeedback.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("fetch", vi.fn());
  Element.prototype.scrollIntoView = vi.fn();
});

describe("Campus AI dialog", () => {
  it("announces the conversation as a live log", () => {
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    const log = screen.getByRole("log");
    expect(log).toHaveAttribute("aria-live", "polite");
    expect(log).toHaveAccessibleName("Conversation");
  });

  it("focuses the question input when opened", async () => {
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    await waitFor(() => expect(screen.getByLabelText("AI question")).toHaveFocus());
  });

  // The trigger lives in the bottom bar and the top bar now, not in this component, so
  // the offline behaviour worth guarding is that the drawer still opens and explains
  // itself rather than leaving the student at a dead end.
  it("opens when offline and explains why instead of being a dead control", () => {
    online.value = false;
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    expect(screen.getByRole("log")).toBeInTheDocument();
    expect(screen.getByText(/No internet connection/i)).toBeInTheDocument();
  });

  it("shows starter chips on an empty transcript", () => {
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    expect(screen.getByRole("button", { name: "আজকের রুটিন কী?" })).toBeInTheDocument();
  });

  it("renders follow-up chips returned by the server", async () => {
    const { release } = deferredFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");
    await act(async () => release());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "পরবর্তী ক্লাস কখন?" })).toBeInTheDocument(),
    );
  });

  it("renders a localized source date, not a raw ISO string", async () => {
    const { release } = deferredFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");
    await act(async () => release());
    await waitFor(() => expect(screen.getByText(/Class Routine/)).toBeInTheDocument());
    // The old code did lastUpdated.slice(0, 10) -> "2026-11-26".
    expect(screen.queryByText(/2026-11-26/)).not.toBeInTheDocument();
  });

  // Escape used to close the dialog mid-request, stranding the answer in a dialog the
  // user could no longer see.
  it("keeps the dialog open while a request is in flight", async () => {
    deferredFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument());

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    expect(screen.getByRole("log")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close chat" })).toBeDisabled();
  });

  it("offers a retry after a cancel instead of spinning forever", async () => {
    abortableFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument());

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    });
    await waitFor(() => expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument());
    // The turn must not be left pending.
    expect(screen.queryByText("…")).not.toBeInTheDocument();
  });

  it("gives every control an accessible name", async () => {
    const { release } = deferredFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");
    await act(async () => release());
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Helpful answer" })).toBeInTheDocument(),
    );

    for (const name of [
      "Helpful answer",
      "Not helpful",
      "Copy answer",
      "Report this answer",
      "Clear chat",
      "Close chat",
    ]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
  });

  it("drops an answer that arrives after the chat was cleared", async () => {
    const { release } = deferredFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Clear chat" }));
    await act(async () => release());

    // The in-flight response must not ghost back into the emptied transcript.
    expect(screen.queryByText("আজ ৩টা ক্লাস আছে।")).not.toBeInTheDocument();
  });
});

describe("Campus AI loading state", () => {
  // The old code drew two waiting affordances at once: a bare "…" under the student's
  // own message AND a "Thinking…" line below the transcript. One indicator, one place.
  it("shows exactly one waiting indicator", async () => {
    deferredFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");

    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());
    expect(count(/Thinking/i)).toBe(1);
    // The bare ellipsis belonged to the pending turn and is gone.
    expect(screen.queryByText("…")).not.toBeInTheDocument();
  });

  it("names the wait in both languages, not as a bare ellipsis", async () => {
    deferredFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent(/চিন্তা করছি/);
    expect(status).toHaveTextContent(/Thinking/);
  });

  // A silent 35s wait reads as a hang. After 8s the indicator must say so.
  it("tells the student when the answer is taking a while", async () => {
    vi.useFakeTimers();
    try {
      deferredFetch();
      render(<AskCampusAi instituteId="i1" />);
      openDialog();
      ask("routine?");
      await act(async () => {
        await Promise.resolve();
      });
      expect(screen.getByRole("status")).toHaveTextContent(/Thinking/);

      await act(async () => {
        vi.advanceTimersByTime(9000);
      });
      expect(screen.getByRole("status")).toHaveTextContent(/Taking a little longer/i);
    } finally {
      vi.useRealTimers();
    }
  });

  it("clears the slow message once the answer arrives", async () => {
    const { release } = deferredFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");
    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());

    await act(async () => release());
    await waitFor(() => expect(screen.getByText("আজ ৩টা ক্লাস আছে।")).toBeInTheDocument());
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByText(/Taking a little longer/i)).not.toBeInTheDocument();
  });

  // The input was disabled while a request was in flight, so a student could not draft
  // their next question during the wait. Only Send should wait.
  it("lets the student keep typing while a request is in flight", async () => {
    deferredFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");
    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());

    const field = screen.getByLabelText("AI question");
    expect(field).not.toBeDisabled();
    fireEvent.change(field, { target: { value: "next question" } });
    expect(field).toHaveValue("next question");
  });

  // A request in flight must not be silently restarted by a second submit.
  it("ignores a second submit while a request is in flight", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetchMock = vi.fn(async () => {
      await gate;
      return { ok: true, json: async () => ANSWER } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("first");
    await waitFor(() => expect(screen.getByRole("status")).toBeInTheDocument());

    // Draft the next question and try to send it mid-flight.
    const field = screen.getByLabelText("AI question");
    fireEvent.change(field, { target: { value: "second" } });
    await act(async () => {
      fireEvent.submit(field.closest("form")!);
    });
    await act(async () => release());

    // Only one request ever left the browser.
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText("first")).toBeInTheDocument();
    expect(screen.getAllByText("আজ ৩টা ক্লাস আছে।")).toHaveLength(1);
  });

  it("gives the cancel control a visible label, not just an icon", async () => {
    deferredFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");
    const cancel = await screen.findByRole("button", { name: "Cancel" });
    expect(cancel).toHaveTextContent(/Cancel/);
  });

  // `busy` lives in the reducer, so it is still false for every caller that runs before
  // React re-renders. Two submits in one tick — a fast double-tap on Send — both passed
  // the guard and fired two requests, charging the student two questions.
  it("sends one request when Send is double-tapped in the same tick", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetchMock = vi.fn(async () => {
      await gate;
      return { ok: true, json: async () => ANSWER } as unknown as Response;
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    const field = screen.getByLabelText("AI question");
    fireEvent.change(field, { target: { value: "one question" } });

    const form = field.closest("form")!;
    await act(async () => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    await act(async () => release());
  });

  // The field became draftable during the wait, so restoring the failed question into it
  // destroyed whatever the student had typed while the request was in flight.
  // Only the `catch` path restores the text — a non-ok response returns before it — so
  // this needs a fetch that rejects, not one that answers with a status.
  it("keeps a draft typed during the wait when the network fails", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        await gate;
        throw new TypeError("Failed to fetch");
      }) as unknown as typeof fetch,
    );

    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");

    const field = screen.getByLabelText("AI question");
    fireEvent.change(field, { target: { value: "next question" } });

    await act(async () => release());
    await waitFor(() => expect(screen.getByText(/Couldn't get an answer/i)).toBeInTheDocument());

    expect(field).toHaveValue("next question");
  });
});

describe("Campus AI error handling", () => {
  // The old code drew the failure twice: once on the turn and once as a notice banner.
  it("reports a failure once, not twice", async () => {
    failingFetch(503, "busy");
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");

    await waitFor(() => expect(screen.getByText(/AI is busy/i)).toBeInTheDocument());
    expect(count(/AI is busy/i)).toBe(1);
  });

  // The server sends busy on 429 (global limit) and limit on 429 (personal limit). The
  // status-first mapping told a student "Daily limit reached" when the AI was just busy.
  it("shows the server's reason, not a guess from the HTTP status", async () => {
    failingFetch(429, "busy");
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");

    await waitFor(() => expect(screen.getByText(/AI is busy/i)).toBeInTheDocument());
    expect(screen.queryByText(/Daily limit|used today's questions/i)).not.toBeInTheDocument();
  });

  it("explains a disabled service instead of calling it busy", async () => {
    failingFetch(503, "disabled");
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");

    await waitFor(() => expect(screen.getByText(/AI service is disabled/i)).toBeInTheDocument());
    expect(screen.queryByText(/AI is busy/i)).not.toBeInTheDocument();
  });

  // Retry on a daily limit can never succeed — it only resets tomorrow.
  it("hides Retry when retrying cannot help", async () => {
    failingFetch(429, "limit");
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");

    await waitFor(() => expect(screen.getByText(/questions/i)).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /Retry/i })).not.toBeInTheDocument();
  });

  it("offers a sign-in path instead of a doomed Retry on an expired session", async () => {
    failingFetch(401, "unauthenticated");
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");

    await waitFor(() => expect(screen.getByText(/session expired/i)).toBeInTheDocument());
    expect(screen.queryByRole("button", { name: /Retry/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Sign in again/i })).toBeInTheDocument();
  });

  it("keeps Retry for a failure that could succeed next time", async () => {
    failingFetch(503, "busy");
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");

    await waitFor(() => expect(screen.getByRole("button", { name: /Retry/i })).toBeInTheDocument());
  });

  it("carries the request id so a failure can be traced in the logs", async () => {
    failingFetch(503, "busy", "cafe1234");
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");

    await waitFor(() => expect(screen.getByText(/Ref: cafe1234/)).toBeInTheDocument());
  });

  // The error text used to sit inside the navy user bubble — destructive red on dark
  // blue, roughly 2.1:1 contrast. It now renders below the bubble on the page background.
  it("renders the failure outside the coloured bubble", async () => {
    failingFetch(503, "busy");
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");

    const message = await screen.findByText(/AI is busy/i);
    const bubble = screen.getByText("routine?").parentElement!;
    expect(bubble.contains(message)).toBe(false);
  });

  it("does not stack a second offline message when asking while offline", async () => {
    online.value = false;
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");

    expect(count(/No internet connection/i)).toBe(1);
  });

  it("surfaces a clipboard failure instead of rejecting unhandled", async () => {
    const { release } = deferredFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("routine?");
    await act(async () => release());
    await screen.findByRole("button", { name: "Copy answer" });

    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy answer" }));
    });
    expect(writeText).toHaveBeenCalled();
  });
});

describe("Campus AI layout", () => {
  it("greets the student instead of opening on an empty transcript", () => {
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    expect(screen.getByText(/I'm your campus buddy/i)).toBeInTheDocument();
  });

  it("hides the character counter until the message gets long", () => {
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    const field = screen.getByLabelText("AI question");

    fireEvent.change(field, { target: { value: "short" } });
    expect(screen.queryByText("5/1000")).not.toBeInTheDocument();

    fireEvent.change(field, { target: { value: "x".repeat(900) } });
    expect(screen.getByText("900/1000")).toBeInTheDocument();
  });

  it("disables Clear only while there is nothing to clear", async () => {
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    expect(screen.getByRole("button", { name: "Clear chat" })).toBeDisabled();

    const { release } = deferredFetch();
    ask("routine?");
    await act(async () => release());
    await waitFor(() => expect(screen.getByText("আজ ৩টা ক্লাস আছে।")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Clear chat" })).toBeEnabled();
  });

  it("wraps a long unbroken string instead of overflowing the bubble", async () => {
    const long = `https://campus-path.app/shop/${"a".repeat(200)}`;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ ...ANSWER, answer: long }),
      })) as unknown as typeof fetch,
    );
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask("long link?");

    // renderSafe wraps a plain line in a <p>, so the break-words rule lives on its parent.
    const line = await screen.findByText(long);
    expect(line.parentElement?.className).toMatch(/break-words/);
  });
});

// Desktop docked the AI because a centred modal took the page away mid-question — the
// student could not read the routine or notice they were asking about. These guard the
// two properties that make the panel a companion rather than a dialog.
describe("Campus AI docked panel", () => {
  it("renders nothing until it is opened", () => {
    render(<AskCampusAi instituteId="i1" docked />);
    expect(screen.queryByRole("log")).not.toBeInTheDocument();
  });

  it("is a complementary panel, not a modal dialog", () => {
    render(<AskCampusAi instituteId="i1" docked />);
    openDialog();

    // No role="dialog" and no aria-modal: a screen reader must not treat the page
    // behind it as inert, because it is not.
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const panel = screen.getByRole("complementary", { name: "Ask Campus AI" });
    expect(panel).not.toHaveAttribute("aria-modal");
    // A vaul sheet would render its scrim over the page. The panel has none.
    expect(document.querySelector("[data-vaul-overlay]")).toBeNull();
  });

  it("keeps the same conversation controls as the sheet", () => {
    render(<AskCampusAi instituteId="i1" docked />);
    openDialog();

    expect(screen.getByRole("log")).toBeInTheDocument();
    expect(screen.getByLabelText("AI question")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close chat" })).toBeInTheDocument();
  });

  it("closes without a request in flight, and stays put during one", async () => {
    render(<AskCampusAi instituteId="i1" docked />);
    openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Close chat" }));
    expect(screen.queryByRole("log")).not.toBeInTheDocument();

    deferredFetch();
    openDialog();
    ask("routine?");
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Close chat" }));
    expect(screen.getByRole("log")).toBeInTheDocument();
  });

  // The panel has no scroll lock, so it scrolls with the page. `scrollIntoView` walks
  // every scrollable ancestor — an answer arriving while the student reads a routine
  // would drag the whole page down to the chat, which is the opposite of "keep working".
  it("scrolls its own transcript and leaves the page where it is", async () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const { release } = deferredFetch();

    render(<AskCampusAi instituteId="i1" docked />);
    openDialog();
    const log = screen.getByRole("log");
    // jsdom reports 0 for scrollHeight, so give it a size to scroll to.
    Object.defineProperty(log, "scrollHeight", { value: 900, configurable: true });

    ask("routine?");
    await act(async () => release());

    expect(log.scrollTop).toBe(900);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});

describe("Campus AI answer feedback", () => {
  /** Render, ask, and wait for the answer so the action row exists. */
  async function answered(question = "routine?") {
    const { release } = deferredFetch();
    render(<AskCampusAi instituteId="i1" />);
    openDialog();
    ask(question);
    await act(async () => release());
    await screen.findByRole("button", { name: "Helpful answer" });
  }

  it("sends the vote with the question, answer and request id", async () => {
    await answered("আজকের রুটিন কী?");
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Helpful answer" }));
    });

    expect(submitAiFeedback).toHaveBeenCalledTimes(1);
    expect(submitAiFeedback).toHaveBeenCalledWith(
      "u1",
      "i1",
      expect.objectContaining({
        vote: "up",
        reported: false,
        question: "আজকের রুটিন কী?",
        answer: ANSWER.answer,
        requestId: "req12345",
      }),
    );
  });

  // A bare thumbs-up used to become "★★★★★ Idea" in the app-feedback table, which an
  // admin could not tell from a student who typed a real 5-star suggestion.
  it("never writes a star rating or an app-feedback category", async () => {
    await answered();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Not helpful" }));
    });

    const draft = submitAiFeedback.mock.calls[0]?.[2] as Record<string, unknown>;
    expect(draft).not.toHaveProperty("rating");
    expect(draft).not.toHaveProperty("category");
    expect(draft).not.toHaveProperty("page");
    expect(draft["vote"]).toBe("down");
  });

  it("does not resend a vote the student already cast", async () => {
    await answered();
    const up = screen.getByRole("button", { name: "Helpful answer" });
    await act(async () => {
      fireEvent.click(up);
    });
    await act(async () => {
      fireEvent.click(up);
    });

    expect(submitAiFeedback).toHaveBeenCalledTimes(1);
  });

  // The thumb used to turn green before the network call, so a failed insert still
  // showed a confirmed vote.
  it("leaves the thumb unlit when the write fails", async () => {
    submitAiFeedback.mockRejectedValueOnce(new Error("offline"));
    await answered();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Helpful answer" }));
    });

    expect(screen.getByRole("button", { name: "Helpful answer" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("lights the thumb once the write succeeds", async () => {
    await answered();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Helpful answer" }));
    });

    expect(screen.getByRole("button", { name: "Helpful answer" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("keeps the student's own words in a report", async () => {
    await answered();
    fireEvent.click(screen.getByRole("button", { name: "Report this answer" }));
    fireEvent.change(screen.getByLabelText("Report reason"), {
      target: { value: "রুম নম্বর ভুল" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send report" }));
    });

    expect(submitAiFeedback).toHaveBeenCalledWith(
      "u1",
      "i1",
      expect.objectContaining({ reported: true, reason: "রুম নম্বর ভুল" }),
    );
  });

  // A report with no text used to be stored as the literal "Wrong answer" and was
  // indistinguishable from a thumbs-down.
  it("stores an empty reason as empty, not as a fake one", async () => {
    await answered();
    fireEvent.click(screen.getByRole("button", { name: "Report this answer" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send report" }));
    });

    const draft = submitAiFeedback.mock.calls[0]?.[2] as Record<string, unknown>;
    expect(draft["reason"]).toBe("");
    expect(draft["reported"]).toBe(true);
  });

  it("keeps a report separate from a vote", async () => {
    await answered();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Helpful answer" }));
    });
    fireEvent.click(screen.getByRole("button", { name: "Report this answer" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send report" }));
    });

    // The report must not carry a vote of its own — null leaves the existing one alone.
    expect(submitAiFeedback.mock.calls[1]?.[2]).toMatchObject({ vote: null, reported: true });
    expect(screen.getByRole("button", { name: "Helpful answer" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("can cancel a report without sending it", async () => {
    await answered();
    fireEvent.click(screen.getByRole("button", { name: "Report this answer" }));
    fireEvent.change(screen.getByLabelText("Report reason"), { target: { value: "typo" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel report" }));

    expect(submitAiFeedback).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Report reason")).not.toBeInTheDocument();
  });

  // The box used to close and discard the text the moment Send was clicked, so a
  // failed send meant retyping from scratch.
  it("keeps the text and the box open when the report fails to send", async () => {
    submitAiFeedback.mockRejectedValueOnce(new Error("offline"));
    await answered();
    fireEvent.click(screen.getByRole("button", { name: "Report this answer" }));
    fireEvent.change(screen.getByLabelText("Report reason"), { target: { value: "ভুল তথ্য" } });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send report" }));
    });

    expect(screen.getByLabelText("Report reason")).toHaveValue("ভুল তথ্য");
  });

  it("marks the answer reported after a successful send", async () => {
    await answered();
    fireEvent.click(screen.getByRole("button", { name: "Report this answer" }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Send report" }));
    });

    expect(screen.getByRole("button", { name: "Report this answer" })).toHaveTextContent(
      /Reported/,
    );
    expect(screen.queryByLabelText("Report reason")).not.toBeInTheDocument();
  });
});
