import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import type {
  AvailabilityDto,
  ResourceDto,
} from "../../../../packages/contracts/dist/index.js";
import { AccessGuard } from "../auth/access.guard.js";
import { Roles } from "../auth/roles.js";
import {
  availabilityQueryInput,
  catalogQueryInput,
  createResourceInput,
  updateResourceInput,
} from "../catalog/catalog-inputs.js";
import { AvailabilityUnavailableError } from "./availability-unavailable.js";

export const RESOURCE_STORE = Symbol("resource-store");
type Resource = ResourceDto;
type Actor = { id: string; authVersion: number };
type RequestWithActor = { user: Actor };
type WriteResult =
  | { kind: "ok"; resource: Resource }
  | { kind: "not-found" | "forbidden" | "conflict" };
type Page = { items: Resource[]; total: number };

/** Database writes must recheck the actor and atomically commit data, audit and events. */
export interface ResourceStore {
  list(query: z.output<typeof catalogQueryInput>): Promise<Page>;
  /** With no interval, evaluate the current snapshot using one consistent database time. */
  availability(
    query: z.output<typeof availabilityQueryInput>,
  ): Promise<{ items: AvailabilityDto[]; total: number }>;
  find(id: string): Promise<Resource | null>;
  create(
    actor: Actor,
    input: z.output<typeof createResourceInput>,
  ): Promise<WriteResult>;
  update(
    actor: Actor,
    id: string,
    input: z.output<typeof updateResourceInput>,
  ): Promise<WriteResult>;
}
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new BadRequestException("Invalid resource request");
  return result.data;
}
function safe(resource: Resource): Resource {
  return {
    id: resource.id,
    locationId: resource.locationId,
    name: resource.name,
    type: resource.type,
    capacity: resource.capacity,
    amenities: resource.amenities,
    status: resource.status,
    ...(resource.location
      ? {
          location: {
            id: resource.location.id,
            name: resource.location.name,
            timezone: resource.location.timezone,
            active: resource.location.active,
          },
        }
      : {}),
  };
}
function result(result: WriteResult): Resource {
  if (result.kind === "ok") return safe(result.resource);
  if (result.kind === "not-found") throw new NotFoundException();
  if (result.kind === "forbidden") throw new ForbiddenException();
  throw new ConflictException();
}

/** Registered by AppModule with the production Prisma adapter. */
@Controller("resources")
@UseGuards(AccessGuard)
export class ResourcesController {
  constructor(@Inject(RESOURCE_STORE) private readonly store: ResourceStore) {}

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

  @Get("availability")
  @Roles("MEMBER", "STAFF", "ADMIN")
  async availability(@Query() query: unknown) {
    const params = parse(availabilityQueryInput, query);
    try {
      const page = await this.store.availability(params);
      return {
        items: page.items.map((item) => ({
          resource: safe(item.resource),
          status: item.status,
          nextChangeAt: item.nextChangeAt,
        })),
        total: page.total,
        page: params.page,
        pageSize: params.pageSize,
      };
    } catch (error) {
      if (error instanceof AvailabilityUnavailableError)
        throw new ServiceUnavailableException(
          "Availability is not available yet",
        );
      throw error;
    }
  }

  @Get(":id")
  @Roles("MEMBER", "STAFF", "ADMIN")
  async find(@Param("id") id: unknown) {
    const resource = await this.store.find(parse(z.uuid(), id));
    if (!resource) throw new NotFoundException();
    return safe(resource);
  }

  @Post()
  @Roles("ADMIN")
  async create(@Req() request: RequestWithActor, @Body() body: unknown) {
    return result(
      await this.store.create(request.user, parse(createResourceInput, body)),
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
        parse(updateResourceInput, body),
      ),
    );
  }

  @Delete(":id")
  @HttpCode(200)
  @Roles("ADMIN")
  async archive(@Req() request: RequestWithActor, @Param("id") id: unknown) {
    return result(
      await this.store.update(request.user, parse(z.uuid(), id), {
        status: "ARCHIVED",
      }),
    );
  }
}
