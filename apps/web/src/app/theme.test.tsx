// @vitest-environment jsdom

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { ThemeProvider, useTheme } from "./theme";
import { ThemeSelector } from "./ThemeSelector";

let systemDark = true;
let systemChange:
  | ((event: MediaQueryListEvent) => void)
  | undefined;

function mockMatchMedia() {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn((query: string) => ({
      matches: systemDark,
      media: query,
      onchange: null,
      addEventListener: (
        _event: string,
        listener: (event: MediaQueryListEvent) => void,
      ) => {
        systemChange = listener;
      },
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function ThemeProbe() {
  const { preference, resolvedTheme, setPreference } = useTheme();

  return (
    <div>
      <output>
        {preference}:{resolvedTheme}
      </output>
      <ThemeSelector />

      <button onClick={() => setPreference("light")}>
        Choose light
      </button>

      <button onClick={() => setPreference("dark")}>
        Choose dark
      </button>

      <button onClick={() => setPreference("system")}>
        Choose system
      </button>
    </div>
  );
}

function renderTheme() {
  return render(
    <ThemeProvider>
      <ThemeProbe />
    </ThemeProvider>,
  );
}

beforeEach(() => {
  systemDark = true;
  systemChange = undefined;
  localStorage.clear();
  mockMatchMedia();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.style.removeProperty("color-scheme");
});

test("follows the system preference and responds to system changes", () => {
  renderTheme();

  expect(screen.getByText("system:dark")).toBeTruthy();
  expect(document.documentElement.dataset.theme).toBe("dark");

  act(() => {
    systemChange?.({ matches: false } as MediaQueryListEvent);
  });

  expect(screen.getByText("system:light")).toBeTruthy();
  expect(document.documentElement.dataset.theme).toBe("light");
});

test("manual theme selection overrides the system preference and is saved", () => {
  renderTheme();

  fireEvent.click(screen.getByRole("button", { name: "Choose light" }));

  expect(screen.getByText("light:light")).toBeTruthy();
  expect(localStorage.getItem("buntu-commons-theme")).toBe("light");

  act(() => {
    systemChange?.({ matches: true } as MediaQueryListEvent);
  });

  expect(screen.getByText("light:light")).toBeTruthy();
});

test("restores a previously saved manual preference", () => {
  localStorage.setItem("buntu-commons-theme", "dark");

  renderTheme();

  expect(screen.getByText("dark:dark")).toBeTruthy();
  expect(document.documentElement.dataset.theme).toBe("dark");
});

test("manual dark selection overrides light system preference and persists", () => {
  systemDark = false;
  renderTheme();

  expect(screen.getByText("system:light")).toBeTruthy();
  expect(document.documentElement.dataset.theme).toBe("light");

  fireEvent.change(screen.getByLabelText("Theme preference"), {
    target: { value: "dark" },
  });

  expect(screen.getByText("dark:dark")).toBeTruthy();
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(document.documentElement.style.colorScheme).toBe("dark");
  expect(localStorage.getItem("buntu-commons-theme")).toBe("dark");
});

test("selecting system default restores automatic OS tracking", () => {
  systemDark = false;
  localStorage.setItem("buntu-commons-theme", "dark");
  renderTheme();

  expect(screen.getByText("dark:dark")).toBeTruthy();

  fireEvent.change(screen.getByLabelText("Theme preference"), {
    target: { value: "system" },
  });

  expect(screen.getByText("system:light")).toBeTruthy();
  expect(document.documentElement.dataset.theme).toBe("light");
  expect(localStorage.getItem("buntu-commons-theme")).toBe("system");

  act(() => {
    systemChange?.({ matches: true } as MediaQueryListEvent);
  });

  expect(screen.getByText("system:dark")).toBeTruthy();
  expect(document.documentElement.dataset.theme).toBe("dark");
});
