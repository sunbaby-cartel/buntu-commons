import { chromium } from "@playwright/test";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";
const password = process.env.SMOKE_DEMO_PASSWORD;
if (!password)
  throw Error("SMOKE_DEMO_PASSWORD is required; it is never printed");
const origin = process.env.SMOKE_WEB_URL || "http://localhost:5173";
const out = new URL("../docs/images/", import.meta.url);
await fs.mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [];
const capturedAt = Date.now();
async function board(context) {
  await context.addInitScript(
    ({ now }) => {
      const RealDate = Date;
      globalThis.Date = class extends RealDate {
        constructor(...args) {
          if (args.length) super(...args);
          else super(now);
        }
        static now() {
          return now;
        }
      };
    },
    { now: capturedAt },
  );
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(origin + "/login");
  await page
    .getByLabel("Email", { exact: true })
    .fill("demo-member@example.test");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/board");
  await page
    .getByRole("combobox", { name: "Location", exact: true })
    .selectOption("00000000-0000-4000-8000-00000000a001");
  await page
    .getByRole("heading", { name: "Demo Desk 1", exact: true })
    .waitFor({ timeout: 30000 });
  await page.locator(".connection.connected").waitFor({ timeout: 20000 });
  await page.addStyleTag({
    content:
      "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}",
  });
  await page.evaluate(() => document.fonts.ready);
  return page;
}
try {
  const desktop = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
  });
  const p = await board(desktop);
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  const m = await board(mobile);
  const variants = [
    { name: "desktop-board", page: p, width: 1440, height: 1000, dpr: 1 },
    { name: "tablet-board", page: p, width: 1024, height: 768, dpr: 1 },
    { name: "mobile-board", page: m, width: 390, height: 844, dpr: 3 },
  ];
  const hashes = {};
  for (let pass = 1; pass <= 2; pass++)
    for (const v of variants) {
      await v.page.setViewportSize({ width: v.width, height: v.height });
      await v.page.evaluate(() => document.fonts.ready);
      await v.page.waitForTimeout(300);
      const bytes = await v.page.screenshot({
        fullPage: true,
        animations: "disabled",
      });
      const hash = createHash("sha256").update(bytes).digest("hex");
      if (pass === 1) {
        hashes[v.name] = hash;
        await fs.writeFile(new URL(v.name + ".png", out), bytes);
      } else {
        await fs.writeFile(
          new URL("../.local/" + v.name + "-repeat.png", import.meta.url),
          bytes,
        );
        if (hash !== hashes[v.name])
          throw Error(
            "Capture differs: " +
              v.name +
              "; inspect decoded pixels before retrying",
          );
      }
    }
  if (errors.length)
    throw Error("Browser page errors observed: " + errors.length);
  console.log(
    JSON.stringify(
      {
        actualBackend: "Supabase via the configured API",
        syntheticVenueOnly: true,
        browserPageErrors: errors.length,
        capturePasses: 2,
        reproducible: true,
        viewports: variants.map(({ name, width, height, dpr }) => ({
          name,
          width,
          height,
          dpr,
          sha256: hashes[name],
        })),
        stabilization:
          "Reduced motion; capture-session-only animation/caret CSS; display clock fixed to actual run start. Real network/data, no source/UI mockups.",
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
