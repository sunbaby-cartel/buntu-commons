import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve, join } from "node:path";
export function supervise(commands, { shutdownTimeoutMs = 8000 } = {}) {
  if (!commands.length) throw Error("At least one service is required");
  const children = commands.map((c) =>
    spawn(c.command, c.args || [], {
      cwd: c.cwd,
      env: c.env || process.env,
      stdio: "inherit",
    }),
  );
  let stopping = false,
    complete;
  const done = new Promise((r) => (complete = r));
  const exited = (p) => p.exitCode !== null || p.signalCode !== null;
  const wait = (p) =>
    exited(p) ? Promise.resolve() : new Promise((r) => p.once("close", r));
  async function stop(code = 0) {
    if (stopping) return done;
    stopping = true;
    const waits = children.map(wait);
    for (const p of children) if (!exited(p)) p.kill("SIGTERM");
    let timer;
    await Promise.race([
      Promise.all(waits),
      new Promise((r) => (timer = setTimeout(r, shutdownTimeoutMs))),
    ]);
    clearTimeout(timer);
    for (const p of children) if (!exited(p)) p.kill("SIGKILL");
    await Promise.all(waits);
    complete(code);
    return done;
  }
  for (const p of children) {
    p.once("error", () => void stop(1));
    p.once("close", (code) => {
      if (!stopping) void stop(code === 0 ? 1 : (code ?? 1));
    });
  }
  return { children, done, stop };
}
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const run = supervise([
    {
      name: "realtime",
      command: join(root, "bin/realtime"),
      args: [],
      cwd: root,
    },
    {
      name: "outbox",
      command: process.execPath,
      args: [join(root, "apps/api/dist/events/worker-main.js")],
      cwd: root,
    },
  ]);
  process.once("SIGTERM", () => void run.stop());
  process.once("SIGINT", () => void run.stop());
  process.exitCode = await run.done;
  if (process.exitCode) console.error("render_service_exit");
}
