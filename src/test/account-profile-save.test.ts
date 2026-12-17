import { describe, expect, it, vi, beforeEach } from "vitest";

/**
 * The Account Center's profile write.
 *
 * Saving the profile used to be an upsert. PostgREST turns an upsert into an
 * INSERT when the row is missing, and the `profiles` table had no INSERT
 * policy, so the statement was rejected with 42501 and the save silently did
 * nothing. The write now updates the existing row and only inserts when
 * there really is no row.
 */

const from = vi.fn();

vi.mock("@/lib/repo/client", () => ({
  db: new Proxy(
    {},
    {
      get: (_target, prop) => {
        if (prop === "from") return from;
        return undefined;
      },
    },
  ),
}));

import { saveAccountProfile, saveUserSettings } from "@/lib/repo/account";

/** A query builder that records the calls and returns a scripted result. */
function table(result: { data?: unknown; error?: unknown }) {
  const calls: string[] = [];
  const builder = {
    update: (row: unknown) => {
      calls.push(`update:${JSON.stringify(row)}`);
      return chain();
    },
    insert: (row: unknown) => {
      calls.push(`insert:${JSON.stringify(row)}`);
      return chain();
    },
    upsert: (row: unknown) => {
      calls.push(`upsert:${JSON.stringify(row)}`);
      return chain();
    },
    select: () => chain(),
    eq: () => chain(),
    maybeSingle: () => Promise.resolve(result),
    then: (resolve: (value: unknown) => unknown) => Promise.resolve(result).then(resolve),
  };
  function chain() {
    return builder;
  }
  return { calls, builder };
}

beforeEach(() => {
  from.mockReset();
});

describe("saving the account profile", () => {
  it("updates the existing row instead of upserting", async () => {
    const { calls, builder } = table({
      data: { display_name: "Rakib", avatar_path: "", phone: "01700000000" },
    });
    from.mockReturnValue(builder);

    const result = await saveAccountProfile("user-1", {
      displayName: "Rakib",
      phone: "01700000000",
    });

    expect(calls[0]).toContain("update:");
    expect(calls.join(" ")).not.toContain("upsert:");
    expect(result).toEqual({ displayName: "Rakib", avatarPath: "", phone: "01700000000" });
  });

  it("inserts only when the row is really missing", async () => {
    const { calls, builder } = table({ data: null });
    from.mockReturnValue(builder);

    await saveAccountProfile("user-1", { displayName: "Rakib" });

    expect(calls[0]).toContain("update:");
    expect(calls[1]).toContain("insert:");
  });

  it("reports the backend's own error", async () => {
    const { builder } = table({
      error: { code: "42501", message: "new row violates row-level security policy" },
    });
    from.mockReturnValue(builder);

    await expect(saveAccountProfile("user-1", { displayName: "Rakib" })).rejects.toThrow(
      /row-level security/,
    );
  });

  it("sends the trimmed name and phone", async () => {
    const { calls, builder } = table({
      data: { display_name: "Rakib", avatar_path: "", phone: "01700000000" },
    });
    from.mockReturnValue(builder);

    await saveAccountProfile("user-1", { displayName: "Rakib", phone: "01700000000" });

    expect(calls[0]).toBe('update:{"display_name":"Rakib","phone":"01700000000"}');
  });
});

describe("saving the account settings", () => {
  it("updates the existing row instead of upserting", async () => {
    const { calls, builder } = table({
      data: {
        language: "bn",
        theme: "dark",
        notification_sound: true,
        push_reminders: true,
        marketing_emails: false,
      },
    });
    from.mockReturnValue(builder);

    const result = await saveUserSettings("user-1", { language: "bn", theme: "dark" });

    expect(calls[0]).toContain("update:");
    expect(calls.join(" ")).not.toContain("upsert:");
    expect(result.language).toBe("bn");
    expect(result.theme).toBe("dark");
  });

  it("inserts only when the row is really missing", async () => {
    const { calls, builder } = table({ data: null });
    from.mockReturnValue(builder);

    await saveUserSettings("user-1", { language: "bn" });

    expect(calls[0]).toContain("update:");
    expect(calls[1]).toContain("insert:");
  });
});
