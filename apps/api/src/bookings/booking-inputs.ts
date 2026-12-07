import { BadRequestException } from "@nestjs/common";
import { z } from "zod";

export const createBookingInput = z
  .object({
    resourceId: z.uuid(),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
  })
  .strict();

export const bookingPageInput = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const checkInInput = z.object({ token: z.string().trim().min(1).max(200) }).strict();

export type CreateBookingInput = z.output<typeof createBookingInput>;

export function parseInput<T>(schema: z.ZodType<T>, input: unknown, message: string): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new BadRequestException(message);
  return result.data;
}
