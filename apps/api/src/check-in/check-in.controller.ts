import { Body, Controller, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { AccessGuard } from "../auth/access.guard.js";
import { Roles } from "../auth/roles.js";
import { checkInInput, parseInput } from "../bookings/booking-inputs.js";
import type { Actor } from "../bookings/booking-support.js";
import { CheckInService } from "./check-in.service.js";

@Controller("check-in")
@UseGuards(AccessGuard)
export class CheckInController {
  constructor(private readonly checkIn: CheckInService) {}

  @Post()
  @HttpCode(200)
  @Roles("STAFF", "ADMIN")
  scan(@Req() req: { user: Actor }, @Body() body: unknown) {
    const { token } = parseInput(checkInInput, body, "A check-in token is required.");
    return this.checkIn.checkIn(req.user, token);
  }
}
