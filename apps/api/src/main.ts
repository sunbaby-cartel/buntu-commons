import "reflect-metadata";
import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { configureApp } from "./configure-app.js";
import { resolveApiSettings } from "./runtime/deployment-settings.js";

config({
  path: fileURLToPath(new URL("../../../.env", import.meta.url)),
  quiet: true,
});

const { port, host } = resolveApiSettings();

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app, process.env.WEB_ORIGIN ?? "http://localhost:5173");
  app.enableShutdownHooks();
  await app.listen(port, host);
}
void bootstrap();
