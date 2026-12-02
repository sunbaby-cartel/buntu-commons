import "reflect-metadata";
import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { configureApp } from "./configure-app.js";

config({
  path: fileURLToPath(new URL("../../../.env", import.meta.url)),
  quiet: true,
});

const rawPort = process.env.API_PORT ?? "3001";
const port = Number(rawPort);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("API_PORT must be a valid port number");
}

const app = await NestFactory.create(AppModule);
configureApp(app, process.env.WEB_ORIGIN ?? "http://localhost:5173");
app.enableShutdownHooks();
await app.listen(port, "127.0.0.1");
