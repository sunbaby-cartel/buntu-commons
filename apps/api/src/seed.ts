import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { hashPassword } from "./auth/password.js";
import { PrismaService } from "./prisma/prisma.service.js";

config({ path: fileURLToPath(new URL("../../../.env", import.meta.url)), quiet: true });

const LOCATION_ID = "00000000-0000-4000-8000-00000000a001";

const RESOURCES = [
  { n: 1, name: "Desk 1", type: "DESK", capacity: 1, amenities: ["Power", "Wi-Fi"] },
  { n: 2, name: "Desk 2", type: "DESK", capacity: 1, amenities: ["Power", "Wi-Fi"] },
  { n: 3, name: "Desk 3", type: "DESK", capacity: 1, amenities: ["Power", "Wi-Fi", "Monitor"] },
  { n: 4, name: "Desk 4", type: "DESK", capacity: 1, amenities: ["Power", "Wi-Fi", "Monitor"] },
  { n: 5, name: "Meeting Room A", type: "MEETING_ROOM", capacity: 6, amenities: ["Whiteboard", "Projector", "Wi-Fi"] },
  { n: 6, name: "Meeting Room B", type: "MEETING_ROOM", capacity: 10, amenities: ["Whiteboard", "Display", "Wi-Fi"] },
  { n: 7, name: "Training Seat 1", type: "TRAINING_SEAT", capacity: 1, amenities: ["Power", "Wi-Fi"] },
  { n: 8, name: "Training Seat 2", type: "TRAINING_SEAT", capacity: 1, amenities: ["Power", "Wi-Fi"] },
] as const;

const DEMO_USERS = [
  { name: "Demo Member", email: "demo-member@example.test", role: "MEMBER" },
  { name: "Demo Staff", email: "demo-staff@example.test", role: "STAFF" },
  { name: "Demo Admin", email: "demo-admin@example.test", role: "ADMIN" },
] as const;

/** Synthetic development data only. Refuses to run unless explicitly opted in. */
async function main() {
  if (process.env.SEED_DEMO_DATA !== "true" || process.env.CONFIRM_DEVELOPMENT_DATABASE !== "true") {
    throw new Error("Refusing to seed: set SEED_DEMO_DATA=true and CONFIRM_DEVELOPMENT_DATABASE=true");
  }
  const password = process.env.DEMO_PASSWORD;
  if (!password || password.length < 12) throw new Error("DEMO_PASSWORD (at least 12 characters) is required");

  const db = new PrismaService();
  await db.$connect();
  try {
    const passwordHash = await hashPassword(password);
    await db.location.upsert({
      where: { id: LOCATION_ID },
      update: {},
      create: { id: LOCATION_ID, name: "Nairobi Commons", timezone: "Africa/Nairobi" },
    });
    for (const r of RESOURCES) {
      const id = "00000000-0000-4000-8000-00000000b" + String(r.n).padStart(3, "0");
      await db.resource.upsert({
        where: { id },
        update: {},
        create: { id, locationId: LOCATION_ID, name: r.name, type: r.type, capacity: r.capacity, amenities: [...r.amenities] },
      });
    }
    // update: {} keeps an existing account untouched, so re-running never resets passwords.
    for (const u of DEMO_USERS) {
      await db.user.upsert({ where: { email: u.email }, update: {}, create: { ...u, passwordHash } });
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
