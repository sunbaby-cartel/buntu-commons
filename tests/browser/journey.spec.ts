import { test, expect, devices, type Page } from "@playwright/test";
import fs from "node:fs/promises";
const venue = "00000000-0000-4000-8000-00000000a001";
const password = process.env.DEMO_PASSWORD!;
async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  const response = page.waitForResponse((r) => r.url().endsWith("/auth/login"));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const auth = await (await response).json();
  await expect(
    page.getByRole("heading", { name: "Room to do your best work." }),
  ).toBeVisible();
  return auth;
}
async function settled(page: Page) {
  await expect(page.locator(".connection")).toHaveText("● Live updates");
  await page
    .getByRole("combobox", { name: "Location", exact: true })
    .selectOption(venue);
  await expect(page.locator(".resource-card")).toHaveCount(8);
  await page.evaluate(() => document.fonts.ready);
}
test("member reserves, Rust updates another browser, staff verifies QR token and checks out", async ({
  browser,
  page,
}) => {
  const frames: string[] = [];
  page.on("websocket", (socket) =>
    socket.on("framereceived", (e) => frames.push(e.payload.toString())),
  );
  await login(page, "amina@buntu.example");
  await settled(page);
  const owner = await browser.newContext({ baseURL: "http://localhost:5173" }),
    staff = await browser.newContext({ baseURL: "http://localhost:5173" }),
    admin = await browser.newContext({ baseURL: "http://localhost:5173" });
  const ownerPage = await owner.newPage(),
    staffPage = await staff.newPage(),
    adminPage = await admin.newPage();
  try {
    await login(ownerPage, "amina@buntu.example");
    await settled(ownerPage);
    await ownerPage
      .getByRole("link", { name: "Explore spaces", exact: true })
      .click();
    await ownerPage
      .getByRole("combobox", { name: "Location", exact: true })
      .selectOption(venue);
    await ownerPage
      .getByLabel("Start (Africa/Nairobi)", { exact: true })
      .fill("2030-01-01T10:00");
    await ownerPage.getByLabel("End", { exact: true }).fill("2030-01-01T11:00");
    const future = ownerPage.waitForResponse(
      (r) =>
        r.url().includes("/resources/availability") &&
        r.url().includes("startsAt="),
    );
    await ownerPage
      .getByRole("button", { name: "Check availability", exact: true })
      .click();
    await future;
    const live = ownerPage.waitForResponse((r) =>
      r.url().includes("/resources/availability"),
    );
    await ownerPage
      .getByRole("link", { name: "Live board", exact: true })
      .click();
    expect(
      new URL((await live).url()).searchParams.has("startsAt"),
      "live board must not inherit future browse interval",
    ).toBe(false);
    await settled(ownerPage);
    await ownerPage
      .getByRole("link", { name: "Explore spaces", exact: true })
      .click();
    await ownerPage
      .getByRole("combobox", { name: "Location", exact: true })
      .selectOption(venue);
    const card = ownerPage.locator(".resource-card").filter({
      has: ownerPage.getByRole("heading", { name: "Desk D-01", exact: true }),
    });
    await card.getByRole("link", { name: /View space/ }).click();
    const start = new Date(Date.now() + 10 * 60000),
      end = new Date(Date.now() + 50 * 60000);
    const local = (d: Date) =>
      new Date(d.getTime() + 3 * 3600000).toISOString().slice(0, 16);
    await ownerPage
      .getByLabel("Start time (Africa/Nairobi)", { exact: true })
      .fill(local(start));
    await ownerPage
      .getByLabel("End time (Africa/Nairobi)", { exact: true })
      .fill(local(end));
    await ownerPage
      .getByRole("button", { name: "Confirm reservation" })
      .click();
    await expect(
      ownerPage.getByRole("heading", { name: "Booking details", exact: true }),
    ).toBeVisible();
    const boardCard = page.locator(".resource-card").filter({
      has: page.getByRole("heading", { name: "Desk D-01", exact: true }),
    });
    await expect(boardCard.getByText(/Next reservation:/)).toBeVisible({
      timeout: 10000,
    });
    expect(frames.some((f) => f.includes("resource.changed"))).toBeTruthy();
    await ownerPage.getByRole("button", { name: "Show check-in QR" }).click();
    const token = await ownerPage
      .getByLabel("Manual check-in token")
      .inputValue();
    expect(token.length).toBeGreaterThan(20);
    await login(staffPage, "staff@buntu.example");
    await staffPage
      .getByRole("link", { name: "Check-in", exact: true })
      .click();
    await staffPage.getByLabel("Check-in token", { exact: true }).fill(token);
    await staffPage.getByRole("button", { name: "Verify & check in" }).click();
    await expect(staffPage.getByRole("status")).toContainText("Checked in.");
    await expect(boardCard.getByText(/Arrival verified/)).toBeVisible();
    await staffPage.getByRole("button", { name: "Verify & check in" }).click();
    await expect(staffPage.getByRole("status")).toContainText(
      "Already checked in",
    );
    await staffPage
      .getByRole("link", { name: "View checked-in booking" })
      .click();
    await staffPage
      .getByRole("button", { name: "Check out & free space" })
      .click();
    await expect(
      staffPage.getByText("Your space is checked out."),
    ).toBeVisible();
    await expect(boardCard.getByText(/Next reservation:/)).toHaveCount(0);
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
    await login(adminPage, "admin@buntu.example");
    await adminPage
      .getByRole("link", { name: "Resources", exact: true })
      .click();
    await expect(
      adminPage.getByRole("heading", { name: "Manage resources" }),
    ).toBeVisible();
    await expect(
      adminPage.getByRole("button", { name: "Create", exact: true }),
    ).toBeVisible();
    await page.clock.setFixedTime(new Date("2026-12-01T12:00:00Z"));
    await page
      .getByRole("combobox", { name: "Space type", exact: true })
      .selectOption("DESK");
    await page
      .getByRole("combobox", { name: "Space type", exact: true })
      .selectOption("");
    await settled(page);
    if (process.env.CAPTURE_SCREENSHOTS === "true") {
      await fs.mkdir("docs/images", { recursive: true });
      async function capture(p: Page, name: string) {
        await p.waitForTimeout(400);
        await p.screenshot({
          path: "docs/images/" + name,
          fullPage: true,
          animations: "disabled",
        });
        const first = await fs.readFile("docs/images/" + name);
        const second = await p.screenshot({
          fullPage: true,
          animations: "disabled",
        });
        expect(
          first.equals(second),
          "repeat capture must be byte-stable",
        ).toBeTruthy();
      }
      await capture(page, "desktop-board.png");
      await page.setViewportSize({ width: 1024, height: 768 });
      await capture(page, "tablet-board.png");
      const mobile = await browser.newContext({
        ...devices["iPhone 13"],
        baseURL: "http://localhost:5173",
        reducedMotion: "reduce",
      });
      const mp = await mobile.newPage();
      await mp.clock.setFixedTime(new Date("2026-12-01T12:00:00Z"));
      await login(mp, "amina@buntu.example");
      await settled(mp);
      await expect(
        mp.getByRole("button", { name: "Sign out", exact: true }),
      ).toBeVisible();
      expect(
        await mp.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBeTruthy();
      await capture(mp, "iphone13-board.png");
      await mobile.close();
    }
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Sign in", exact: true }),
    ).toBeVisible();
  } finally {
    await owner.close();
    await staff.close();
    await admin.close();
  }
});
