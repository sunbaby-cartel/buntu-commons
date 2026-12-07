import {
  Body,
  Controller,
  Header,
  HttpCode,
  Inject,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import { AccessGuard } from "./access.guard.js";
import {
  ConnectionTickets,
  TicketIdentityInvalidError,
} from "./connection-tickets.js";
import { InternalServiceGuard } from "./internal-service.guard.js";
import { Roles } from "./roles.js";

export const CONNECTION_TICKETS = Symbol("connection-tickets");
const input = z.strictObject({
  ticket: z
    .string()
    .length(43)
    .regex(/^[A-Za-z0-9_-]+$/),
});
const CONNECTION_LIFETIME_MS = 60_000;

/** Runtime ticket endpoints use persistent single-use storage and authenticated internal consumption. */
@Controller("auth")
export class ConnectionTicketsController {
  constructor(
    @Inject(CONNECTION_TICKETS) private readonly tickets: ConnectionTickets,
  ) {}

  @Post("ws-ticket")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  @UseGuards(AccessGuard)
  @Roles("MEMBER", "STAFF", "ADMIN")
  async issue(@Req() request: { user: { id: string; authVersion: number } }) {
    try {
      return await this.tickets.issue({
        userId: request.user.id,
        authVersion: request.user.authVersion,
      });
    } catch (error) {
      if (error instanceof TicketIdentityInvalidError)
        throw new UnauthorizedException();
      throw error;
    }
  }
}

@Controller("internal/ws-tickets")
@UseGuards(InternalServiceGuard)
export class InternalTicketsController {
  constructor(
    @Inject(CONNECTION_TICKETS) private readonly tickets: ConnectionTickets,
  ) {}

  @Post("consume")
  @HttpCode(200)
  @Header("Cache-Control", "no-store")
  async consume(@Body() body: unknown) {
    const parsed = input.safeParse(body);
    if (!parsed.success) throw new UnauthorizedException("Invalid ticket");
    const result = await this.tickets.consume(parsed.data.ticket);
    if (!result) throw new UnauthorizedException("Invalid ticket");
    return {
      userId: result.userId,
      connectionExpiresAt: new Date(
        Date.now() + CONNECTION_LIFETIME_MS,
      ).toISOString(),
    };
  }
}
