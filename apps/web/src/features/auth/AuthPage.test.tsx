// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "../../app/auth";
import { setAccessToken } from "../../lib/api";
import { AuthPage } from "./AuthPage";

afterEach(() => {
  cleanup();
  setAccessToken("");
  vi.unstubAllGlobals();
});

function BoardProbe() {
  const { user } = useAuth();
  return <p>Signed in as {user?.name}</p>;
}

function renderAuth() {
  return render(
    <MemoryRouter initialEntries={["/register"]}>
      <AuthProvider>
        <Routes>
          <Route path="/register" element={<AuthPage key="register" register />} />
          <Route path="/login" element={<AuthPage key="login" />} />
          <Route path="/board" element={<BoardProbe />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

test("registration handles generic confirmation and signs in separately", async () => {
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const payload = JSON.parse(String(init?.body));
    if (input.endsWith("/auth/register")) {
      expect(payload).toEqual({ name: "Judith Kerubo", email: "judith@example.test", password: "a long passphrase" });
      return new Response(JSON.stringify({ message: "If eligible, accepted." }), { status: 202 });
    }
    if (input.endsWith("/auth/login")) {
      expect(payload).toEqual({ email: "judith@example.test", password: "a long passphrase" });
      return new Response(JSON.stringify({ accessToken: "temporary-token", user: {
        id: "c4c96eb8-2a82-4c28-86e3-84bab8395413", name: "Judith Kerubo", email: "judith@example.test", role: "MEMBER", active: true,
      } }), { status: 200 });
    }
    throw new Error("Unexpected request");
  });
  vi.stubGlobal("fetch", fetchMock);
  renderAuth();
  fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Judith Kerubo" } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "judith@example.test" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a long passphrase" } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect((await screen.findByRole("status")).textContent).toContain("If your details were eligible");
  expect(screen.queryByText(/Signed in as/)).toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "judith@example.test" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a long passphrase" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(screen.getByText("Signed in as Judith Kerubo")).toBeTruthy());
});

test("registration checks Unicode password length on submit and focuses the password", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  renderAuth();
  const name = screen.getByLabelText("Your name") as HTMLInputElement;
  const email = screen.getByLabelText("Email") as HTMLInputElement;
  const password = screen.getByLabelText("Password") as HTMLInputElement;
  fireEvent.change(name, { target: { value: "Judith Kerubo" } });
  fireEvent.change(email, { target: { value: "judith@example.test" } });
  fireEvent.change(password, { target: { value: "😀".repeat(8) } });
  fireEvent.click(screen.getByRole("button", { name: "Create account" }));
  expect(screen.getByText("Password must be at least 15 characters.")).toBeTruthy();
  expect(document.activeElement).toBe(password);
  expect(password.getAttribute("aria-invalid")).toBe("true");
  expect(password.getAttribute("aria-describedby")).toContain("auth-form-error");
  expect(fetchMock).not.toHaveBeenCalled();
  fireEvent.change(password, { target: { value: "a longer passphrase" } });
  expect(password.getAttribute("aria-invalid")).toBe("false");
  expect(screen.queryByText("Password must be at least 15 characters.")).toBeNull();
});
