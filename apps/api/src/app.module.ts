import { Module } from "@nestjs/common";
import { HealthController } from "./health.controller.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { SecurityModule } from "./runtime/security.module.js";
import { BookingsModule } from "./bookings/bookings.module.js";
import { PrismaAccounts } from "./runtime/prisma-accounts.js";
import { PrismaLocations, PrismaResources } from "./runtime/prisma-catalog.js";
import {
  UsersController,
  ACCOUNT_ADMINISTRATION,
  ACCOUNT_DIRECTORY,
} from "./users/users.controller.js";
import { AccountAdministration } from "./users/account-administration.js";
import {
  LocationsController,
  LOCATION_STORE,
} from "./locations/locations.controller.js";
import {
  ResourcesController,
  RESOURCE_STORE,
} from "./resources/resources.controller.js";
import { OutboxWorker } from "./events/outbox.worker.js";
@Module({
  imports: [PrismaModule, SecurityModule, BookingsModule],
  controllers: [
    HealthController,
    UsersController,
    LocationsController,
    ResourcesController,
  ],
  providers: [
    PrismaLocations,
    PrismaResources,
    OutboxWorker,
    {
      provide: ACCOUNT_ADMINISTRATION,
      inject: [PrismaAccounts],
      useFactory: (accounts: PrismaAccounts) =>
        new AccountAdministration(accounts),
    },
    { provide: ACCOUNT_DIRECTORY, useExisting: PrismaAccounts },
    { provide: LOCATION_STORE, useExisting: PrismaLocations },
    { provide: RESOURCE_STORE, useExisting: PrismaResources },
  ],
})
export class AppModule {}
