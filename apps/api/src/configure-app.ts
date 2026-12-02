import type { INestApplication } from "@nestjs/common";

export function configureApp(app: INestApplication, webOrigin: string) {
  app.setGlobalPrefix("api/v1");
  app.enableCors({ origin: webOrigin });
}
