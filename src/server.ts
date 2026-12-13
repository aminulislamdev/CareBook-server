import app from "./app.ts";
import { env } from "./config/env.ts";
import { ensureDatabaseIndexes } from "./database/indexes.ts";
import { closeDb, connectDb, isMongoConfigured, pingDb } from "./database/mongo-client.ts";
import { logger } from "./lib/logger.ts";

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function start(): Promise<void> {
  if (isMongoConfigured()) {
    await connectDb();

    if (!(await pingDb())) {
      throw new Error("MongoDB readiness check failed.");
    }

    await ensureDatabaseIndexes();
    logger.info("MongoDB readiness check passed");
  } else {
    logger.warn("MongoDB is not configured; starting without a database connection");
  }

  const server = app.listen(env.port, () => {
    logger.info("API listening", { port: env.port, environment: env.nodeEnv });
  });

  let shuttingDown = false;

  async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info("Shutting down", { signal });

    const timeout = setTimeout(() => {
      logger.error("Shutdown timed out");
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    timeout.unref();

    server.close(() => {
      void (async () => {
        try {
          // TODO(shutdown): Better Auth's Mongo adapter builds field-level
          // indexes fire-and-forget and exposes no readiness signal, so an
          // immediate close can log MongoClientClosedError for pending index
          // builds. No data is corrupted; indexes are retried on next startup.
          // See WORKFLOW.md section 11 (known issue).
          await closeDb();
          clearTimeout(timeout);
          logger.info("Shutdown complete");
          process.exit(0);
        } catch {
          logger.error("Shutdown cleanup failed");
          process.exit(1);
        }
      })();
    });
  }

  process.on("SIGINT", () => {
    void shutdown("SIGINT");
  });
  process.on("SIGTERM", () => {
    void shutdown("SIGTERM");
  });
}

start().catch((error: unknown) => {
  logger.error("Failed to start API", { error: error instanceof Error ? error.name : "unknown" });
  process.exit(1);
});
