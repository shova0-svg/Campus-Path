// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  // Deploy target: Vercel (the config package defaults to cloudflare-module).
  // Nitro needs an explicit scanDirs to discover server/api routes.
  nitro: { preset: "vercel", scanDirs: ["server"] } as unknown as { preset?: string },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    // Pre-bundle the UI libraries up front so the dev server never re-optimizes mid-session,
    // which leaves an open preview with two React copies ("reading 'useMemo'" of null).
    optimizeDeps: {
      include: [
        "sonner",
        "@radix-ui/react-alert-dialog",
        "@radix-ui/react-dialog",
        "@radix-ui/react-label",
        "@radix-ui/react-select",
        "@radix-ui/react-slot",
        "class-variance-authority",
        "clsx",
        "lucide-react",
        "tailwind-merge",
      ],
    },
    build: {
      rollupOptions: {
        output: {
          // Keep the shared UI libraries in a chunk of their own.
          //
          // They are used by both the public landing page and the signed-in
          // app, so without this rule Vite's heuristic sometimes folds
          // tailwind-merge and the Radix primitives into the entry chunk.
          // That chunk is what a signed-out visitor downloads, and the rule
          // keeps it small and stable as the app's import graph changes.
          manualChunks(id: string) {
            if (!id.includes("node_modules")) return undefined;
            if (id.includes("tailwind-merge") || id.includes("clsx")) return "ui-utils";
            if (id.includes("@radix-ui")) return "ui-radix";
            return undefined;
          },
        },
      },
    },
  },
});
