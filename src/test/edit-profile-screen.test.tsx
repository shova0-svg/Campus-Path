import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The Edit profile screen.
 *
 * Tapping Save used to look like it did nothing: the write was rejected by
 * the row-level security policy and the screen showed one generic message for
 * every failure. These tests pin the behaviour the student sees — a loading
 * state, a success toast, the real reason on a failure, a Save button that is
 * only disabled while saving or when nothing changed, and a photo failure
 * that never blocks the name.
 */

const saveAccountProfile = vi.fn();
const uploadAvatar = vi.fn();
const deleteAvatar = vi.fn();
const loadAccountProfile = vi.fn();
const toastSuccess = vi.fn();
const toastError = vi.fn();
const publishDisplayName = vi.fn();

vi.mock("@/lib/repo/account", () => ({
  loadAccountProfile: (...args: unknown[]) => loadAccountProfile(...args),
  saveAccountProfile: (...args: unknown[]) => saveAccountProfile(...args),
}));

vi.mock("@/lib/avatar", () => ({
  avatarUrl: (path: string) => (path ? `https://cdn.test/${path}` : ""),
  uploadAvatar: (...args: unknown[]) => uploadAvatar(...args),
  deleteAvatar: (...args: unknown[]) => deleteAvatar(...args),
}));

vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => toastSuccess(...args),
    error: (...args: unknown[]) => toastError(...args),
  },
}));

vi.mock("@/hooks/use-auth", () => ({
  useAuth: () => ({
    user: { id: "user-1", email: "student@example.test" },
    displayName: "Old Name",
    loading: false,
    signOut: async () => {},
    setDisplayName: publishDisplayName,
  }),
}));

vi.mock("@/hooks/use-preferences", () => ({
  usePreferences: () => ({
    language: "en",
    theme: "system",
    setLanguage: vi.fn(),
    setTheme: vi.fn(),
    t: (key: string) => key,
  }),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  // The route module calls this at import time; the options are not used here.
  createFileRoute: () => (options: unknown) => ({ options }),
  // The account navigation reads the current path to mark the active item.
  useRouterState: ({ select }: { select: (state: unknown) => unknown }) =>
    select({ location: { pathname: "/settings/profile" } }),
}));

import { EditProfilePage } from "@/routes/settings.profile";

/** The screen's component. */
function ProfileScreen() {
  return <EditProfilePage />;
}

beforeEach(() => {
  saveAccountProfile.mockReset();
  uploadAvatar.mockReset();
  deleteAvatar.mockReset();
  loadAccountProfile.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
  publishDisplayName.mockReset();
  loadAccountProfile.mockResolvedValue({
    displayName: "Old Name",
    avatarPath: "",
    phone: "01700000000",
  });
  saveAccountProfile.mockResolvedValue({
    displayName: "New Name",
    avatarPath: "",
    phone: "01700000000",
  });
});

describe("The Edit profile screen", () => {
  it("saves the name and the phone with the right payload", async () => {
    render(<ProfileScreen />);
    await waitFor(() => expect(loadAccountProfile).toHaveBeenCalledWith("user-1"));

    const name = screen.getByLabelText("displayName");
    fireEvent.change(name, { target: { value: "New Name" } });

    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() =>
      expect(saveAccountProfile).toHaveBeenCalledWith("user-1", {
        displayName: "New Name",
        phone: "01700000000",
      }),
    );
  });

  it("shows a success toast after the save", async () => {
    render(<ProfileScreen />);
    await waitFor(() => expect(loadAccountProfile).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText("displayName"), { target: { value: "New Name" } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalled());
  });

  it("publishes the new name so it appears without a reload", async () => {
    render(<ProfileScreen />);
    await waitFor(() => expect(loadAccountProfile).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText("displayName"), { target: { value: "New Name" } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => expect(publishDisplayName).toHaveBeenCalledWith("New Name"));
  });

  it("shows the real reason when the save fails", async () => {
    saveAccountProfile.mockRejectedValue({
      code: "42501",
      message: "new row violates row-level security policy",
    });

    render(<ProfileScreen />);
    await waitFor(() => expect(loadAccountProfile).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText("displayName"), { target: { value: "New Name" } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    const message = String(toastError.mock.calls[0]?.[0] ?? "");
    expect(message).toMatch(/Permission denied|row-level security/i);
    expect(message).not.toMatch(/^Could not save profile$/);
  });

  it("disables Save while the save is running", async () => {
    // A deferred promise, so the save stays pending until the test releases it.
    let release: () => void = () => {};
    const pending = new Promise<{ displayName: string; avatarPath: string; phone: string }>(
      (resolve) => {
        release = () => resolve({ displayName: "New Name", avatarPath: "", phone: "" });
      },
    );
    saveAccountProfile.mockImplementation(() => pending);

    render(<ProfileScreen />);
    await waitFor(() => expect(loadAccountProfile).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText("displayName"), { target: { value: "New Name" } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: /saving/i }).hasAttribute("disabled")).toBe(true),
    );

    release();
    // After the save the fields match what was stored, so Save goes quiet
    // again — the button is only ever disabled while saving or when nothing
    // has changed.
    await waitFor(() =>
      expect(screen.getByRole("button", { name: /saved|save/i }).hasAttribute("disabled")).toBe(
        true,
      ),
    );
  });

  it("disables Save when nothing has changed", async () => {
    render(<ProfileScreen />);
    await waitFor(() => expect(loadAccountProfile).toHaveBeenCalled());

    const button = screen.getByRole("button", { name: /save/i });
    expect(button.hasAttribute("disabled")).toBe(true);
  });

  it("keeps Save enabled once something changes", async () => {
    render(<ProfileScreen />);
    await waitFor(() => expect(loadAccountProfile).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText("displayName"), { target: { value: "New Name" } });
    expect(screen.getByRole("button", { name: /save/i }).hasAttribute("disabled")).toBe(false);
  });

  it("shows a validation message for an empty name", async () => {
    render(<ProfileScreen />);
    await waitFor(() => expect(loadAccountProfile).toHaveBeenCalled());

    fireEvent.change(screen.getByLabelText("displayName"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(saveAccountProfile).not.toHaveBeenCalled();
  });

  it("does not let a failed photo upload block the name", async () => {
    uploadAvatar.mockResolvedValue({ ok: false, reason: "storage" });

    render(<ProfileScreen />);
    await waitFor(() => expect(loadAccountProfile).toHaveBeenCalled());

    const file = new File(["x"], "a.png", { type: "image/png" });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    expect(input).toBeTruthy();
    fireEvent.change(input!, { target: { files: [file] } });

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    // The name was never blocked by the photo failure.
    fireEvent.change(screen.getByLabelText("displayName"), { target: { value: "New Name" } });
    fireEvent.click(screen.getByRole("button", { name: /save/i }));
    await waitFor(() => expect(saveAccountProfile).toHaveBeenCalled());
  });

  it("saves the photo on its own when the upload succeeds", async () => {
    uploadAvatar.mockResolvedValue({ ok: true, path: "user-1/a.png" });

    render(<ProfileScreen />);
    await waitFor(() => expect(loadAccountProfile).toHaveBeenCalled());

    const file = new File(["x"], "a.png", { type: "image/png" });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    fireEvent.change(input!, { target: { files: [file] } });

    await waitFor(() =>
      expect(saveAccountProfile).toHaveBeenCalledWith("user-1", { avatarPath: "user-1/a.png" }),
    );
  });
});
