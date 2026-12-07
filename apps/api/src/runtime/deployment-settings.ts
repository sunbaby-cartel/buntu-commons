type Environment = Record<string, string | undefined>;
export function resolveApiSettings(env: Environment = process.env) {
  const source = env.PORT !== undefined ? "PORT" : "API_PORT";
  const raw = env.PORT ?? env.API_PORT ?? "3001";
  const port = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(source + " must be a valid port number");
  return { port, host: env.VERCEL === "1" ? "0.0.0.0" : "127.0.0.1" };
}
export function outboxAutoStart(env: Environment = process.env) {
  return env.VERCEL !== "1" && env.OUTBOX_DISABLED !== "true";
}
