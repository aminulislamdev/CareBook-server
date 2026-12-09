import app from "./app.ts";
import { env } from "./config/env.ts";
import { logger } from "./lib/logger.ts";

const server = app.listen(env.port, () => {
  logger.info("API listening", { port: env.port, environment: env.nodeEnv });
});

function shutdown(signal: string): void {
  logger.info("Shutting down", { signal });
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
