import { test, expect, vi, afterEach } from "vitest";
import { request } from "./api";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
test("public deployment API base is used instead of the local-only proxy", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test/api/v1/");
  const fetcher = vi.fn(
    async (_input: RequestInfo | URL, _options?: RequestInit) =>
      new Response(JSON.stringify({ items: [] })),
  );
  vi.stubGlobal("fetch", fetcher);
  await request("/resources");
  expect(fetcher.mock.calls[0]?.[0]).toBe(
    "https://api.example.test/api/v1/resources",
  );
});
test("local development keeps the same-origin API prefix by default", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "");
  const fetcher = vi.fn(
    async (_input: RequestInfo | URL, _options?: RequestInit) =>
      new Response(JSON.stringify({ items: [] })),
  );
  vi.stubGlobal("fetch", fetcher);
  await request("/resources");
  expect(fetcher.mock.calls[0]?.[0]).toBe("/api/v1/resources");
});
