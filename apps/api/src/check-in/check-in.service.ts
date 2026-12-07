import { currentActor } from "../runtime/prisma-accounts.js";
import { createHash, randomBytes } from "node:crypto";
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { BookingDto } from "../../../../packages/contracts/dist/index.js";
import { checkInWindow, TOKEN_MAX_TTL_MS } from "../bookings/booking-rules.js";
import {
  bookingInclude,
  databaseNow,
  lockBooking,
  publishResourceChange,
  toBookingDto,
  type Actor,
  type Tx,
} from "../bookings/booking-support.js";
import { PrismaService } from "../prisma/prisma.service.js";

/** Only a SHA-256 hash is stored; the token is 256 random bits, so a fast hash is sufficient. */
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

@Injectable()
export class CheckInService {
  constructor(private readonly db: PrismaService) {}

  /** Owner asks for a token. Issuing a new one revokes any earlier unused token (rotation). */
  async issueToken(
    actor: Actor,
    bookingId: string,
  ): Promise<{ token: string; expiresAt: string }> {
    const token = randomBytes(32).toString("base64url");
    return this.db.$transaction(async (tx: Tx) => {
      if (!(await currentActor(tx, actor))) throw new ForbiddenException();
      const booking = await lockBooking(tx, bookingId);
      if (!booking || booking.userId !== actor.id)
        throw new NotFoundException("Booking not found.");
      if (booking.status !== "CONFIRMED")
        throw new ConflictException(
          "Only confirmed bookings can be checked in.",
        );
      const now = await databaseNow(tx);
      const { opensAt, closesAt } = checkInWindow(booking);
      if (now < opensAt)
        throw new ConflictException(
          "Check-in opens 15 minutes before the booking starts.",
        );
      if (now >= closesAt)
        throw new ConflictException(
          "The check-in window for this booking has closed.",
        );
      const expiresAt = new Date(
        Math.min(now.getTime() + TOKEN_MAX_TTL_MS, closesAt.getTime()),
      );
      await tx.checkInToken.updateMany({
        where: { bookingId, usedAt: null, revoked: false },
        data: { revoked: true },
      });
      await tx.checkInToken.create({
        data: { bookingId, tokenHash: hashToken(token), expiresAt },
      });
      return { token, expiresAt: expiresAt.toISOString() };
    });
  }

  /** Staff scan. Everything is re-checked after the locks, so a duplicate or racing scan cannot double-transition. */
  async checkIn(
    actor: Actor,
    rawToken: string,
  ): Promise<{ booking: BookingDto; alreadyCheckedIn: boolean }> {
    if (actor.role === "MEMBER") throw new ForbiddenException();
    const hash = hashToken(rawToken.trim());
    const found = await this.db.checkInToken.findUnique({
      where: { tokenHash: hash },
      select: { bookingId: true },
    });
    if (!found) throw new NotFoundException("Check-in token not recognised.");

    return this.db.$transaction(async (tx: Tx) => {
      if (!(await currentActor(tx, actor))) throw new ForbiddenException();
      const booking = await lockBooking(tx, found.bookingId);
      const token = await tx.checkInToken.findUnique({
        where: { tokenHash: hash },
      });
      if (!booking || !token)
        throw new NotFoundException("Check-in token not recognised.");

      if (token.usedAt) {
        // Duplicate scan: report the existing check-in; create nothing new.
        if (booking.status === "CHECKED_IN")
          return { booking: toBookingDto(booking), alreadyCheckedIn: true };
        throw new ConflictException("This token has already been used.");
      }
      if (token.revoked) {
        throw new ConflictException(
          "This token was replaced or cancelled. Ask the member for a new QR code.",
        );
      }
      const now = await databaseNow(tx);
      if (token.expiresAt <= now) {
        throw new ConflictException(
          "This token has expired. Ask the member for a new QR code.",
        );
      }
      if (booking.status !== "CONFIRMED") {
        throw new ConflictException(
          "This booking is " +
            booking.status.toLowerCase().replace("_", " ") +
            ".",
        );
      }
      const { opensAt, closesAt } = checkInWindow(booking);
      if (now < opensAt || now >= closesAt)
        throw new ConflictException(
          "Outside the check-in window for this booking.",
        );

      const changed = await tx.booking.updateMany({
        where: { id: booking.id, status: "CONFIRMED" },
        data: { status: "CHECKED_IN", checkedInAt: now },
      });
      if (changed.count !== 1)
        throw new ConflictException(
          "This booking can no longer be checked in.",
        );
      await tx.checkInToken.update({
        where: { id: token.id },
        data: { usedAt: now },
      });
      await publishResourceChange(tx, booking.resourceId);
      const fresh = await tx.booking.findUniqueOrThrow({
        where: { id: booking.id },
        include: bookingInclude,
      });
      return { booking: toBookingDto(fresh), alreadyCheckedIn: false };
    });
  }
}
