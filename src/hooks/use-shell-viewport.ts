import { useEffect, useState } from "react";

/**
 * Breakpoints from docs/design/DESIGN.md §7.1.
 *
 * These match Tailwind's default screen sizes so the CSS and the JS agree.
 */
export const BREAKPOINTS = {
  /** Phone: bottom navigation. */
  phone: 0,
  /** Tablet: compact left rail. */
  tablet: 640,
  /** Laptop and up: collapsible sidebar plus top bar. */
  laptop: 1024,
  /** Desktop: wider container and sidebar. */
  desktop: 1440,
  /** Very wide screens: centred, never stretched. */
  wide: 1920,
} as const;

export type ShellMode = "phone" | "tablet" | "laptop";

export interface ShellViewport {
  mode: ShellMode;
  width: number;
  /** True once the real viewport is known. */
  ready: boolean;
}

function readMode(width: number): ShellMode {
  if (width >= BREAKPOINTS.laptop) return "laptop";
  if (width >= BREAKPOINTS.tablet) return "tablet";
  return "phone";
}

/**
 * Reports the current shell mode.
 *
 * The first render always returns the phone layout so the server-rendered
 * markup and the first client render match exactly — the app is server
 * rendered and a mismatch here would be a hydration error.
 */
export function useShellViewport(): ShellViewport {
  const [state, setState] = useState<ShellViewport>({
    mode: "phone",
    width: 0,
    ready: false,
  });

  useEffect(() => {
    const update = () => {
      const width = window.innerWidth;
      setState({ mode: readMode(width), width, ready: true });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return state;
}
