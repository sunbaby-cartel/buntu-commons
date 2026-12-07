import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import type { AccountDto } from "../../../../packages/contracts/dist/index.js";
import { AccessGuard } from "../auth/access.guard.js";
import { Roles } from "../auth/roles.js";
import { catalogQueryInput } from "../catalog/catalog-inputs.js";
import { AccountAdministration } from "./account-administration.js";

export const ACCOUNT_ADMINISTRATION = Symbol("account-administration");
export const ACCOUNT_DIRECTORY = Symbol("account-directory");
type Actor = { id: string; authVersion: number };
type RequestWithActor = { user: Actor };
type DirectoryAccount = AccountDto;

/** Implementations must recheck the actor and return only records the actor may view. */
export interface AccountDirectory {
  list(
    actor: Actor,
    query: z.output<typeof catalogQueryInput>,
  ): Promise<
    | { kind: "ok"; items: DirectoryAccount[]; total: number }
    | { kind: "forbidden" }
  >;
}

/** Registered by AppModule with the production Prisma adapters. */
@Controller("users")
@UseGuards(AccessGuard)
@Roles("ADMIN")
export class UsersController {
  constructor(
    @Inject(ACCOUNT_ADMINISTRATION)
    private readonly administration: AccountAdministration,
    @Inject(ACCOUNT_DIRECTORY) private readonly directory: AccountDirectory,
  ) {}

  @Get()
  @Header("Cache-Control", "no-store")
  async list(@Req() request: RequestWithActor, @Query() query: unknown) {
    const params = catalogQueryInput.safeParse(query);
    if (!params.success) throw new BadRequestException("Invalid account query");
    const result = await this.directory.list(request.user, params.data);
    if (result.kind === "forbidden") throw new ForbiddenException();
    return {
      items: result.items.map((item) => ({
        id: item.id,
        name: item.displayName,
        displayName: item.displayName,
        email: item.email,
        role: item.role,
        active: item.active,
      })),
      total: result.total,
      page: params.data.page,
      pageSize: params.data.pageSize,
    };
  }

  @Patch(":id")
  @Header("Cache-Control", "no-store")
  async update(
    @Req() request: RequestWithActor,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const result = await this.administration.update(request.user, id, body);
    if (result.kind === "invalid")
      throw new BadRequestException("Invalid account update");
    if (result.kind === "forbidden") throw new ForbiddenException();
    if (result.kind === "not-found") throw new NotFoundException();
    if (result.kind === "last-admin")
      throw new ConflictException(
        "At least one active administrator is required",
      );
    if (result.kind !== "updated" && result.kind !== "unchanged")
      throw new Error("Unknown account update result");
    return {
      id: result.account.id,
      role: result.account.role,
      active: result.account.active,
    };
  }
}
