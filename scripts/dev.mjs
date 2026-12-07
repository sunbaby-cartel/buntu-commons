import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import net from "node:net";
const require = createRequire(
  new URL("../apps/api/package.json", import.meta.url),
);
require("dotenv").config({
  path: new URL("../.env", import.meta.url),
  quiet: true,
});
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const webPort = Number(
  new URL(process.env.WEB_ORIGIN || "http://localhost:5173").port || 5173,
);
for (const port of [
  Number(process.env.API_PORT || 3001),
  Number(process.env.REALTIME_PORT || 3002),
  webPort,
]) {
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error("Invalid configured development port");
  await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", () =>
      reject(
        Error(
          "Development port " +
            port +
            " is occupied; stop the existing project instance first",
        ),
      ),
    );
    probe.listen(port, "127.0.0.1", () => probe.close(resolve));
  });
}
const commands = [
  [npm, ["--prefix", "apps/api", "run", "dev"]],
  [
    npm,
    [
      "--prefix",
      "apps/web",
      "run",
      "dev",
      "--",
      "--port",
      String(webPort),
      "--strictPort",
    ],
  ],
  ["cargo", ["run", "--manifest-path", "apps/realtime/Cargo.toml"]],
];
const children = commands.map(([command, args]) =>
  spawn(command, args, {
    stdio: "inherit",
    detached: process.platform !== "win32",
  }),
);
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    try {
      if (process.platform !== "win32") process.kill(-child.pid, "SIGTERM");
      else child.kill("SIGTERM");
    } catch {}
  }
  process.exitCode = code;
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop());
for (const child of children) {
  child.on("error", () => stop(1));
  child.on("exit", (code) => stop(code ?? 1));
}
