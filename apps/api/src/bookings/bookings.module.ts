import { SecurityModule } from "../runtime/security.module.js";
import { Module } from "@nestjs/common";
import { CheckInController } from "../check-in/check-in.controller.js";
import { CheckInService } from "../check-in/check-in.service.js";
import { PrismaModule } from "../prisma/prisma.module.js";
import { BookingsController } from "./bookings.controller.js";
import { BookingsService } from "./bookings.service.js";

/** Runtime authorization is exported by SecurityModule for the booking guards. */
@Module({
  imports: [PrismaModule, SecurityModule],
  controllers: [BookingsController, CheckInController],
  providers: [BookingsService, CheckInService],
  exports: [BookingsService, CheckInService],
})
export class BookingsModule {}
