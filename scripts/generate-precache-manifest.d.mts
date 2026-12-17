/** Types for the build-time precache manifest generator. */

export declare const SHELL_KEY: string;
export declare const SHELL_ROUTES: string[];

export interface PrecacheManifest {
  version: string;
  shell: string;
  shellRoutes: string[];
  assets: string[];
  bytes: number;
  count: number;
}

export declare function buildManifest(staticDir: string): PrecacheManifest;
export declare function stampWorkerVersion(staticDir: string, version: string): boolean;
