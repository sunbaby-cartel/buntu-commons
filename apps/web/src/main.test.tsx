// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { screen } from "@testing-library/react";

test("application entry renders the login page within its router", async () => {
  window.history.replaceState({}, "", "/login");
  Object.defineProperty(window, "matchMedia", { configurable: true, value: () => ({
    matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }) });
  const root = document.createElement("div");
  root.id = "root";
  document.body.append(root);
  await import("./main");
  expect(await screen.findByRole("heading", { name: "Welcome back" })).toBeTruthy();
  root.remove();
});
