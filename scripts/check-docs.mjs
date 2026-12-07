import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
const root = resolve(process.argv[2] === "--root" ? process.argv[3] : ".");
const files = [];
function scan(p) {
  if (!existsSync(p)) return;
  for (const e of readdirSync(p, { withFileTypes: true })) {
    const q = join(p, e.name);
    if (e.isDirectory()) scan(q);
    else if (q.endsWith(".md")) files.push(q);
  }
}
if (existsSync(root + "/README.md")) files.push(root + "/README.md");
scan(root + "/docs");
let links = 0;
for (const p of files) {
  const text = readFileSync(p, "utf8");
  if (text.split("```").length % 2 !== 1)
    throw Error("Unbalanced code fences: " + p);
  for (const m of text.matchAll(/\]\(([^)]+)\)/g)) {
    const url = m[1].split("#")[0];
    if (!url || /^(https?:|mailto:)/.test(url)) continue;
    links++;
    if (!existsSync(resolve(dirname(p), decodeURIComponent(url))))
      throw Error("Broken link: " + p + " -> " + url);
  }
}
console.log(`Checked ${files.length} documents and ${links} local links.`);
