import { Module } from "@nestjs/common";
import { CheckInController } from "../check-in/check-in.controller.js";
import { CheckInService } from "../check-in/check-in.service.js";
import { PrismaModule } from "../prisma/prisma.module.js";
import { BookingsController } from "./bookings.controller.js";
import { BookingsService } from "./bookings.service.js";

/**
 * TODO (with Yvonne): AccessGuard needs the AUTHORIZATION provider. Once her auth module exports it,
 * add that module to `imports` here, then register this module and Errors in AppModule/configureApp.
 */
@Module({
  imports: [PrismaModule],
  controllers: [BookingsController, CheckInController],
  providers: [BookingsService, CheckInService],
  exports: [BookingsService, CheckInService],
})
export class BookingsModule {}
