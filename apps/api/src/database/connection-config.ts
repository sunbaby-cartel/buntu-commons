import { config } from "dotenv";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
export const repositoryRoot = fileURLToPath(
  new URL("../../../../", import.meta.url),
);
config({ path: repositoryRoot + ".env", quiet: true });
const bundledCAPath = fileURLToPath(
  new URL("../../certs/supabase-root-2021.crt", import.meta.url),
);
export function connectionConfig(input = process.env.DATABASE_URL) {
  if (!input) throw new Error("DATABASE_URL is required");
  const url = new URL(input);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const providerCA = /supabase\.(co|com)$/.test(url.hostname)
    ? bundledCAPath
    : undefined;
  const caPath = process.env.DATABASE_SSL_CA_PATH || providerCA;
  for (const k of ["sslmode", "sslrootcert", "sslcert", "sslkey"])
    url.searchParams.delete(k);
  return {
    connectionString: url.toString(),
    max: process.env.VERCEL === "1" ? 1 : 3,
    options: "-c timezone=UTC",
    connectionTimeoutMillis: 15000,
    ...(local
      ? {}
      : {
          ssl: {
            rejectUnauthorized: true,
            ...(caPath ? { ca: readFileSync(caPath, "utf8") } : {}),
          },
        }),
  };
}
export function migrationConnection() {
  const cfg = connectionConfig(
    process.env.DATABASE_URL || "postgresql://unused@127.0.0.1:5432/unused",
  );
  const url = new URL(cfg.connectionString);
  if (cfg.ssl) {
    url.searchParams.set("sslmode", "verify-full");
    const ca =
      process.env.DATABASE_SSL_CA_PATH ||
      (/supabase\.(co|com)$/.test(url.hostname) ? bundledCAPath : undefined);
    if (ca) url.searchParams.set("sslrootcert", ca);
  }
  return url.toString();
}
