import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  ForbiddenException,
  ConflictException,
} from "@nestjs/common";
import { z } from "zod";
import type { LocationDto } from "../../../../packages/contracts/dist/index.js";
import { AccessGuard } from "../auth/access.guard.js";
import { Roles } from "../auth/roles.js";
import {
  catalogQueryInput,
  createLocationInput,
  updateLocationInput,
} from "../catalog/catalog-inputs.js";

export const LOCATION_STORE = Symbol("location-store");
type Location = LocationDto;
type Actor = { id: string; authVersion: number };
type RequestWithActor = { user: Actor };
type WriteResult =
  | { kind: "ok"; location: Location }
  | { kind: "not-found" | "forbidden" | "conflict" };

/** Writes must recheck the actor and commit data, audit and events atomically. */
export interface LocationStore {
  list(
    query: z.output<typeof catalogQueryInput>,
  ): Promise<{ items: Location[]; total: number }>;
  find(id: string): Promise<Location | null>;
  create(
    actor: Actor,
    input: z.output<typeof createLocationInput>,
  ): Promise<WriteResult>;
  update(
    actor: Actor,
    id: string,
    input: z.output<typeof updateLocationInput>,
  ): Promise<WriteResult>;
}

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new BadRequestException("Invalid location request");
  return result.data;
}
function safe(location: Location): Location {
  return {
    id: location.id,
    name: location.name,
    timezone: location.timezone,
    active: location.active,
  };
}
function result(result: WriteResult): Location {
  if (result.kind === "ok") return safe(result.location);
  if (result.kind === "not-found") throw new NotFoundException();
  if (result.kind === "forbidden") throw new ForbiddenException();
  throw new ConflictException();
}

/** Registered by AppModule with the production Prisma adapter. */
@Controller("locations")
@UseGuards(AccessGuard)
export class LocationsController {
  constructor(@Inject(LOCATION_STORE) private readonly store: LocationStore) {}

  @Get()
  @Roles("MEMBER", "STAFF", "ADMIN")
  async list(@Query() query: unknown) {
    const params = parse(catalogQueryInput, query);
    const page = await this.store.list(params);
    return {
      items: page.items.map(safe),
      total: page.total,
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  @Get(":id")
  @Roles("MEMBER", "STAFF", "ADMIN")
  async find(@Param("id") id: unknown) {
    const location = await this.store.find(parse(z.uuid(), id));
    if (!location) throw new NotFoundException();
    return safe(location);
  }

  @Post()
  @Roles("ADMIN")
  async create(@Req() request: RequestWithActor, @Body() body: unknown) {
    return result(
      await this.store.create(request.user, parse(createLocationInput, body)),
    );
  }

  @Patch(":id")
  @Roles("ADMIN")
  async update(
    @Req() request: RequestWithActor,
    @Param("id") id: unknown,
    @Body() body: unknown,
  ) {
    return result(
      await this.store.update(
        request.user,
        parse(z.uuid(), id),
        parse(updateLocationInput, body),
      ),
    );
  }

  @Delete(":id")
  @HttpCode(200)
  @Roles("ADMIN")
  async archive(@Req() request: RequestWithActor, @Param("id") id: unknown) {
    return result(
      await this.store.update(request.user, parse(z.uuid(), id), {
        active: false,
      }),
    );
  }
}
