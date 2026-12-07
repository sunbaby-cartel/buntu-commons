import { Errors } from "./common/errors.js";
import type { INestApplication } from "@nestjs/common";

export function configureApp(app: INestApplication, webOrigin: string) {
  app.useGlobalFilters(new Errors());
  app.setGlobalPrefix("api/v1");
  app.enableCors({ origin: webOrigin });
}
