import { currentActor } from "../runtime/prisma-accounts.js";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type {
  BookingDto,
  PageDto,
} from "../../../../packages/contracts/dist/index.js";
import { isExclusionViolation } from "../common/errors.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { MAX_BOOKING_DURATION_MS } from "./booking-rules.js";
import type { CreateBookingInput } from "./booking-inputs.js";
import {
  bookingInclude,
  canSee,
  databaseNow,
  lockBooking,
  lockResource,
  publishResourceChange,
  toBookingDto,
  type Actor,
  type Tx,
} from "./booking-support.js";

@Injectable()
export class BookingsService {
  constructor(private readonly db: PrismaService) {}

  /**
   * Create: lock the resource row (serialises concurrent attempts for the same space), validate the
   * clock AFTER the lock, insert. The booking_no_overlap constraint is the final backstop, and
   * its violation becomes a 409.
   */
  async create(actor: Actor, input: CreateBookingInput): Promise<BookingDto> {
    const startsAt = new Date(input.startsAt);
    const endsAt = new Date(input.endsAt);
    if (!(endsAt > startsAt))
      throw new BadRequestException("End time must be after start time.");
    if (endsAt.getTime() - startsAt.getTime() > MAX_BOOKING_DURATION_MS) {
      throw new BadRequestException("A booking can last at most 12 hours.");
    }
    try {
      return await this.db.$transaction(async (tx: Tx) => {
        if (!(await currentActor(tx, actor))) throw new ForbiddenException();
        if (!(await lockResource(tx, input.resourceId)))
          throw new NotFoundException("Space not found.");
        const resource = await tx.resource.findUniqueOrThrow({
          where: { id: input.resourceId },
          include: { location: true },
        });
        if (resource.status !== "ACTIVE" || !resource.location.active) {
          throw new ConflictException(
            "This space is currently unavailable for new reservations.",
          );
        }
        const now = await databaseNow(tx);
        if (startsAt <= now)
          throw new BadRequestException("Start time must be in the future.");
        const booking = await tx.booking.create({
          data: {
            userId: actor.id,
            resourceId: input.resourceId,
            startsAt,
            endsAt,
          },
          include: bookingInclude,
        });
        await publishResourceChange(tx, input.resourceId);
        return toBookingDto(booking);
      });
    } catch (error) {
      if (isExclusionViolation(error))
        throw new ConflictException("That time is no longer available.");
      throw error;
    }
  }

  async list(
    actor: Actor,
    page: number,
    pageSize: number,
  ): Promise<PageDto<BookingDto>> {
    const where = actor.role === "MEMBER" ? { userId: actor.id } : {};
    const [rows, total] = await Promise.all([
      this.db.booking.findMany({
        where,
        include: bookingInclude,
        orderBy: [{ startsAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.db.booking.count({ where }),
    ]);
    return { items: rows.map(toBookingDto), total, page, pageSize };
  }

  /** Members only ever see their own bookings; someone else's booking is "not found", not "forbidden". */
  async get(actor: Actor, id: string): Promise<BookingDto> {
    const booking = await this.db.booking.findUnique({
      where: { id },
      include: bookingInclude,
    });
    if (!booking || !canSee(actor, booking))
      throw new NotFoundException("Booking not found.");
    return toBookingDto(booking);
  }

  /** Members cancel their own CONFIRMED bookings; staff can also cancel CHECKED_IN ones. */
  async cancel(actor: Actor, id: string): Promise<BookingDto> {
    return this.db.$transaction(async (tx: Tx) => {
      if (!(await currentActor(tx, actor))) throw new ForbiddenException();
      const booking = await lockBooking(tx, id);
      if (!booking || !canSee(actor, booking))
        throw new NotFoundException("Booking not found.");
      const cancellable =
        booking.status === "CONFIRMED" ||
        (actor.role !== "MEMBER" && booking.status === "CHECKED_IN");
      if (!cancellable)
        throw new ConflictException("This booking can no longer be cancelled.");
      const now = await databaseNow(tx);
      const updated = await tx.booking.update({
        where: { id },
        data: { status: "CANCELLED" },
        include: bookingInclude,
      });
      await tx.checkInToken.updateMany({
        where: { bookingId: id, usedAt: null, revoked: false },
        data: { revoked: true },
      });
      await publishResourceChange(tx, booking.resourceId);
      return toBookingDto(updated);
    });
  }

  /**
   * Staff check-out. COMPLETED bookings are outside the exclusion constraint, so the rest of the
   * booked interval is released immediately.
   */
  async checkOut(actor: Actor, id: string): Promise<BookingDto> {
    if (actor.role === "MEMBER") throw new ForbiddenException();
    return this.db.$transaction(async (tx: Tx) => {
      if (!(await currentActor(tx, actor))) throw new ForbiddenException();
      const booking = await lockBooking(tx, id);
      if (!booking) throw new NotFoundException("Booking not found.");
      if (booking.status !== "CHECKED_IN")
        throw new ConflictException(
          "Only a checked-in booking can be checked out.",
        );
      const now = await databaseNow(tx);
      const updated = await tx.booking.update({
        where: { id },
        data: { status: "COMPLETED", actualEndAt: now },
        include: bookingInclude,
      });
      await publishResourceChange(tx, booking.resourceId);
      return toBookingDto(updated);
    });
  }
}
