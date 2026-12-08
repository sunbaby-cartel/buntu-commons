// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const webRoot = existsSync(resolve("apps/web/index.html"))
  ? resolve("apps/web")
  : process.cwd();
const html = readFileSync(resolve(webRoot, "index.html"), "utf8");
const page = new DOMParser().parseFromString(html, "text/html");
const asset = (href: string) => resolve(webRoot, "public", href.slice(1));

describe("Buntu Commons browser branding", () => {
  it("advertises a self-contained branded vector favicon", () => {
    const link = page.querySelector<HTMLLinkElement>(
      'link[rel="icon"][type="image/svg+xml"]',
    );
    expect(link, "The document must declare its SVG favicon").not.toBeNull();
    expect(link!.getAttribute("href")).toBe("/buntu-commons-icon.svg");
    const svg = new DOMParser().parseFromString(
      readFileSync(asset(link!.getAttribute("href")!), "utf8"),
      "image/svg+xml",
    );
    expect(svg.querySelector("parsererror")).toBeNull();
    expect(svg.documentElement.getAttribute("viewBox")).toBe("0 0 64 64");
    expect(svg.querySelector("title")?.textContent).toBe("Buntu Commons");
    expect(svg.querySelectorAll("path").length).toBeGreaterThan(0);
    expect(svg.querySelector("script, image, use, text")).toBeNull();
  });

  it("ships a real multi-size ICO fallback for browser tabs", () => {
    const link = page.querySelector<HTMLLinkElement>(
      'link[rel="icon"][type="image/x-icon"]',
    );
    expect(link, "Legacy browsers need a declared ICO fallback").not.toBeNull();
    const data = readFileSync(asset(link!.getAttribute("href")!));
    expect(data.readUInt16LE(0)).toBe(0);
    expect(data.readUInt16LE(2)).toBe(1);
    expect(data.readUInt16LE(4)).toBe(3);
    const widths = Array.from({ length: 3 }, (_, i) => data[6 + i * 16]);
    expect(widths).toEqual([16, 32, 48]);
  });

  it("ships a 180px PNG touch icon without external dependencies", () => {
    const link = page.querySelector<HTMLLinkElement>(
      'link[rel="apple-touch-icon"]',
    );
    expect(link, "Saved browser shortcuts need a touch icon").not.toBeNull();
    expect(link!.getAttribute("sizes")).toBe("180x180");
    const path = asset(link!.getAttribute("href")!);
    expect(existsSync(path)).toBe(true);
    const data = readFileSync(path);
    expect(data.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect(data.readUInt32BE(16)).toBe(180);
    expect(data.readUInt32BE(20)).toBe(180);
  });
});
