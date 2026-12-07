import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkInWindow,
  TOKEN_MAX_TTL_MS,
  MAX_BOOKING_DURATION_MS,
} from "../../dist/bookings/booking-rules.js";
const startsAt = new Date("2027-01-10T10:00:00Z");
test("arrival window opens fifteen minutes before the reservation", () =>
  assert.equal(
    checkInWindow({
      startsAt,
      endsAt: new Date("2027-01-10T12:00:00Z"),
    }).opensAt.toISOString(),
    "2027-01-10T09:45:00.000Z",
  ));
test("arrival window closes thirty minutes after start for longer reservations", () =>
  assert.equal(
    checkInWindow({
      startsAt,
      endsAt: new Date("2027-01-10T12:00:00Z"),
    }).closesAt.toISOString(),
    "2027-01-10T10:30:00.000Z",
  ));
test("a short reservation cannot be checked into beyond its end", () =>
  assert.equal(
    checkInWindow({
      startsAt,
      endsAt: new Date("2027-01-10T10:10:00Z"),
    }).closesAt.toISOString(),
    "2027-01-10T10:10:00.000Z",
  ));
test("arrival tokens and booking duration retain explicit security bounds", () => {
  assert.equal(TOKEN_MAX_TTL_MS, 300000);
  assert.equal(MAX_BOOKING_DURATION_MS, 43200000);
});
