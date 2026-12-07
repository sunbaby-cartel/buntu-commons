import { defineConfig } from "prisma/config";
import { migrationConnection } from "./src/database/connection-config.js";
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/runtime-migrations" },
  datasource: { url: migrationConnection() },
});
