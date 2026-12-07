/** Business rules in one place. The member UI text repeats the check-in and QR rules. */
export const CHECK_IN_OPENS_BEFORE_MS = 15 * 60_000;
export const CHECK_IN_CLOSES_AFTER_START_MS = 30 * 60_000;
export const TOKEN_MAX_TTL_MS = 5 * 60_000;
/** Team decision: nothing in the docs sets a maximum; 12 hours stops absurd reservations. */
export const MAX_BOOKING_DURATION_MS = 12 * 3_600_000;

/** Half-open window [opensAt, closesAt): opens 15 min before start; closes 30 min after start or at the end, whichever is first. */
export function checkInWindow(booking: { startsAt: Date; endsAt: Date }) {
  return {
    opensAt: new Date(booking.startsAt.getTime() - CHECK_IN_OPENS_BEFORE_MS),
    closesAt: new Date(
      Math.min(booking.startsAt.getTime() + CHECK_IN_CLOSES_AFTER_START_MS, booking.endsAt.getTime()),
    ),
  };
}
