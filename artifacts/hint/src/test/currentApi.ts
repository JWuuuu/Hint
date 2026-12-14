import { vi } from "vitest";

export const currentHealth = () => Response.json({ status: "ready", migrationCount: 10, expectedMigrationCount: 10 });

// Existing endpoint fixtures count actual operations (e.g. spending an invite),
// separately from the public, credential-free health check.
export function stubCurrentApi(request: (url: string, init: RequestInit) => unknown) {
  vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
    url.endsWith("/api/health") ? Promise.resolve(currentHealth()) : request(url, init));
}
