import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { PrismaService } from "./prisma/prisma.service.js";
import { PrismaAccounts } from "./runtime/prisma-accounts.js";
import { AdminBootstrap } from "./users/admin-bootstrap.js";
async function main() {
  if (process.env.CONFIRM_DEVELOPMENT_DATABASE !== "true")
    throw Error("Explicit development target confirmation required");
  const db = new PrismaService();
  try {
    const result = await new AdminBootstrap(new PrismaAccounts(db)).execute(
      {
        displayName: process.env.ADMIN_NAME,
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD,
      },
      "CREATE_FIRST_ADMIN",
    );
    console.log("Administrator bootstrap:", result.kind);
    if (result.kind !== "created") process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}
if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
)
  main().catch(() => {
    console.error(
      "Administrator bootstrap failed; check explicit confirmation and required inputs. No credentials printed.",
    );
    process.exitCode = 1;
  });
