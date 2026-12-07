import { test } from "node:test";
import assert from "node:assert/strict";
import { supervise } from "../../scripts/render-start.mjs";
const node = (name, code) => ({
  name,
  command: process.execPath,
  args: ["-e", code],
});
test("one unexpected service exit stops its sibling and returns failure", async () => {
  const run = supervise(
    [
      node("failed", "setTimeout(()=>process.exit(17),200)"),
      node("sibling", "setInterval(()=>{},1000)"),
    ],
    { shutdownTimeoutMs: 500 },
  );
  assert.equal(await run.done, 17);
  assert.ok(
    run.children.every((p) => p.exitCode !== null || p.signalCode !== null),
  );
});
test("explicit shutdown stops every owned child and completes cleanly", async () => {
  const run = supervise(
    [
      node("one", "setInterval(()=>{},1000)"),
      node("two", "setInterval(()=>{},1000)"),
    ],
    { shutdownTimeoutMs: 500 },
  );
  await run.stop();
  assert.equal(await run.done, 0);
  assert.ok(
    run.children.every((p) => p.exitCode !== null || p.signalCode !== null),
  );
});
test("a failed executable launch does not leave the other service running", async () => {
  const run = supervise(
    [
      {
        name: "missing",
        command: "/nonexistent-buntu-realtime-binary",
        args: [],
      },
      node("sibling", "setInterval(()=>{},1000)"),
    ],
    { shutdownTimeoutMs: 500 },
  );
  assert.equal(await run.done, 1);
  assert.ok(
    run.children[1].exitCode !== null || run.children[1].signalCode !== null,
  );
});
