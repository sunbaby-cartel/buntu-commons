import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { AccessGuard } from "../auth/access.guard.js";
import { Roles } from "../auth/roles.js";
import { CheckInService } from "../check-in/check-in.service.js";
import { bookingPageInput, createBookingInput, parseInput } from "./booking-inputs.js";
import type { Actor } from "./booking-support.js";
import { BookingsService } from "./bookings.service.js";

type RequestWithActor = { user: Actor };
const idInput = z.uuid();

@Controller("bookings")
@UseGuards(AccessGuard)
export class BookingsController {
  constructor(
    private readonly bookings: BookingsService,
    private readonly checkIn: CheckInService,
  ) {}

  @Post()
  @Roles("MEMBER", "STAFF", "ADMIN")
  create(@Req() req: RequestWithActor, @Body() body: unknown) {
    return this.bookings.create(req.user, parseInput(createBookingInput, body, "Invalid booking request."));
  }

  @Get()
  @Roles("MEMBER", "STAFF", "ADMIN")
  list(@Req() req: RequestWithActor, @Query() query: unknown) {
    const { page, pageSize } = parseInput(bookingPageInput, query, "Invalid paging request.");
    return this.bookings.list(req.user, page, pageSize);
  }

  @Get(":id")
  @Roles("MEMBER", "STAFF", "ADMIN")
  get(@Req() req: RequestWithActor, @Param("id") id: unknown) {
    return this.bookings.get(req.user, parseInput(idInput, id, "Invalid booking id."));
  }

  @Post(":id/cancel")
  @HttpCode(200)
  @Roles("MEMBER", "STAFF", "ADMIN")
  cancel(@Req() req: RequestWithActor, @Param("id") id: unknown) {
    return this.bookings.cancel(req.user, parseInput(idInput, id, "Invalid booking id."));
  }

  @Post(":id/check-in-token")
  @HttpCode(200)
  @Roles("MEMBER", "STAFF", "ADMIN")
  issueToken(@Req() req: RequestWithActor, @Param("id") id: unknown) {
    return this.checkIn.issueToken(req.user, parseInput(idInput, id, "Invalid booking id."));
  }

  @Post(":id/check-out")
  @HttpCode(200)
  @Roles("STAFF", "ADMIN")
  checkOut(@Req() req: RequestWithActor, @Param("id") id: unknown) {
    return this.bookings.checkOut(req.user, parseInput(idInput, id, "Invalid booking id."));
  }
}
