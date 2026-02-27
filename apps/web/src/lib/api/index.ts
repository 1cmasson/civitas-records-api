/**
 * API Adapter Entry Point
 *
 * Exports the correct adapter based on NEXT_PUBLIC_API_MODE.
 * - "mock" (default) → in-memory mock data
 * - "live" → real HTTP calls to researcher API
 */

import type { ApiAdapter } from "./types";
import { mockAdapter } from "./mock";
import { liveAdapter } from "./client";

export type { ApiAdapter } from "./types";
export * from "./types";

const mode = process.env.NEXT_PUBLIC_API_MODE || "mock";

export const api: ApiAdapter = mode === "live" ? liveAdapter : mockAdapter;
