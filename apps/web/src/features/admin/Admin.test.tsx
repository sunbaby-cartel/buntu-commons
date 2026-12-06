// @vitest-environment jsdom
import { test, expect, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { Admin } from "./Admin";
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
test("resource administration navigates beyond its first list page", async () => {
  const location = {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Buntu fixture",
    timezone: "UTC",
    active: true,
  };
  const rows = Array.from({ length: 21 }, (_, i) => ({
    id: "resource-" + i,
    locationId: location.id,
    name: "Desk " + String(i + 1).padStart(2, "0"),
    type: "DESK",
    capacity: 1,
    amenities: ["Power"],
    status: "ACTIVE",
    version: 1,
  }));
  vi.stubGlobal("fetch", async (input: string) => {
    const url = new URL(input, "http://localhost");
    const page = Number(url.searchParams.get("page") ?? 1),
      pageSize = Number(url.searchParams.get("pageSize") ?? 100);
    const data = url.pathname.endsWith("/locations")
      ? url.searchParams.has("page")
        ? { items: [location], page: 1, pageSize: 100, total: 1 }
        : [location]
      : {
          items: rows.slice((page - 1) * pageSize, page * pageSize),
          page,
          pageSize,
          total: 21,
        };
    return new Response(JSON.stringify(data), { status: 200 });
  });
  render(
    <MemoryRouter>
      <Admin mode="resources" />
    </MemoryRouter>,
  );
  await screen.findByRole("heading", { name: "Desk 01" });
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await waitFor(() =>
    expect(screen.getByRole("heading", { name: "Desk 21" })).toBeTruthy(),
  );
  expect(screen.queryByRole("heading", { name: "Desk 01" })).toBeNull();
});

test("failed edit preserves editing state and displays an error alert", async () => {
  const location = {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Buntu fixture",
    timezone: "UTC",
    active: true,
  };
  const resource = {
    id: "resource-1",
    locationId: location.id,
    name: "Desk 01",
    type: "DESK",
    capacity: 1,
    amenities: ["Power"],
    status: "ACTIVE",
    version: 1,
  };
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://localhost");
    if (init?.method === "PATCH") {
      return new Response(
        JSON.stringify({ message: "Already exists" }),
        { status: 409 },
      );
    }
    const data = url.pathname.endsWith("/locations")
      ? { items: [location], page: 1, pageSize: 100, total: 1 }
      : { items: [resource], page: 1, pageSize: 20, total: 1 };
    return new Response(JSON.stringify(data), { status: 200 });
  });

  render(
    <MemoryRouter>
      <Admin mode="resources" />
    </MemoryRouter>,
  );

  await screen.findByRole("heading", { name: "Desk 01" });
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));

  const nameInput = screen.getByLabelText("Name") as HTMLInputElement;
  expect(nameInput.value).toBe("Desk 01");
  fireEvent.change(nameInput, { target: { value: "Desk 02" } });
  fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

  await waitFor(() =>
    expect(screen.getByRole("alert").textContent).toContain("Already exists"),
  );
  expect((screen.getByLabelText("Name") as HTMLInputElement).value).toBe(
    "Desk 02",
  );
  expect(screen.getByRole("button", { name: "Save changes" })).toBeTruthy();
});
