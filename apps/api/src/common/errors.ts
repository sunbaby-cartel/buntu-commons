import { Logger, Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from "@nestjs/common";

function describe(error: unknown): string {
  const plain = error instanceof Error ? error.message : String(error);
  try {
    return plain + " " + JSON.stringify(error, Object.getOwnPropertyNames(error as object));
  } catch {
    return plain; // circular structures: fall back to the message
  }
}

/** PostgreSQL 23P01 (exclusion_violation): the booking_no_overlap constraint rejected an overlap. */
export function isExclusionViolation(error: unknown): boolean {
  return /\b23P01\b|booking_no_overlap/.test(describe(error));
}

/** PostgreSQL 23514 (check_violation). */
export function isCheckViolation(error: unknown): boolean {
  return /\b23514\b/.test(describe(error));
}

type Reply = { status(code: number): { json(body: unknown): void } };

/** Turns database failures into safe responses: never echo SQL, table names or driver details. */
@Catch()
export class Errors implements ExceptionFilter {
  private readonly logger = new Logger("Errors");

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Reply>();
    if (exception instanceof HttpException) {
      response.status(exception.getStatus()).json(exception.getResponse());
      return;
    }
    if (isExclusionViolation(exception)) {
      response.status(409).json({ statusCode: 409, message: "That time is no longer available." });
      return;
    }
    if (isCheckViolation(exception)) {
      response.status(400).json({ statusCode: 400, message: "The request contains invalid values." });
      return;
    }
    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    response.status(500).json({ statusCode: 500, message: "Something went wrong. Please try again." });
  }
}
