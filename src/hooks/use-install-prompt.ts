import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** iOS never fires `beforeinstallprompt`; it needs a manual instruction. */
export function needsHomeScreenHint(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
  return isIOS && !window.matchMedia("(display-mode: standalone)").matches;
}

export interface InstallState {
  /** A real install prompt is available (Chromium / Android). */
  canPrompt: boolean;
  /** iOS: the user must add the app from the share sheet. */
  needsManualHint: boolean;
  /** True once the app is already installed and running standalone. */
  isInstalled: boolean;
  install: () => Promise<void>;
}

/**
 * Tracks the browser install prompt.
 *
 * Everything is read after mount so the server-rendered markup always matches
 * the first client render.
 */
export function useInstallPrompt(): InstallState {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [needsManualHint, setNeedsManualHint] = useState(false);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setPromptEvent(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    setNeedsManualHint(needsHomeScreenHint());
    setIsInstalled(window.matchMedia("(display-mode: standalone)").matches);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  async function install() {
    if (!promptEvent) return;
    await promptEvent.prompt();
    await promptEvent.userChoice;
    setPromptEvent(null);
  }

  return {
    canPrompt: promptEvent !== null,
    needsManualHint,
    isInstalled,
    install,
  };
}
