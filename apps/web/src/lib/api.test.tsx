// @vitest-environment jsdom
import { afterEach, test, expect, vi } from "vitest";
import { renderHook, act, waitFor, cleanup } from "@testing-library/react";
import { request, useData, useLocations } from "./api";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("empty proxy errors report the HTTP status instead of a JSON parse error", async () => {
  vi.stubGlobal("fetch", async () => new Response("", { status: 502 }));

  await expect(request("/auth/register", { method: "POST" })).rejects.toThrow(
    "Request failed (502)",
  );
});

test("same-query refresh failure retains the last authoritative snapshot", async () => {
  let offline = false;
  vi.stubGlobal("fetch", async () => {
    if (offline) throw new Error("API offline");
    return new Response(JSON.stringify({ value: "last known desk" }), {
      status: 200,
    });
  });
  const { result } = renderHook(() =>
    useData<{ value: string }>("/snapshot", { retainOnRefresh: true }),
  );
  await waitFor(() =>
    expect(result.current.data?.value).toBe("last known desk"),
  );
  offline = true;
  act(() => result.current.refresh());
  await waitFor(() => expect(result.current.error).toBe("API offline"));
  expect(result.current.data?.value).toBe("last known desk");
});

test("location selector loads all server pages instead of hiding the 101st location", async () => {
  const locations = Array.from({ length: 101 }, (_, i) => ({
    id: "00000000-0000-4000-8000-" + String(i + 1).padStart(12, "0"),
    name: "Town " + (i + 1),
    timezone: "UTC",
    active: true,
  }));
  vi.stubGlobal("fetch", async (input: string) => {
    const page = Number(
      new URL(input, "http://localhost").searchParams.get("page"),
    );
    return new Response(
      JSON.stringify({
        items: locations.slice((page - 1) * 100, page * 100),
        page,
        pageSize: 100,
        total: 101,
      }),
      { status: 200 },
    );
  });
  const { result } = renderHook(() => useLocations());
  await waitFor(() => expect(result.current.data?.length).toBe(101));
  expect(result.current.data?.at(-1)?.name).toBe("Town 101");
});
