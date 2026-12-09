import express from "express";
import { errorHandler } from "./middleware/error-handler.ts";
import { notFoundHandler } from "./middleware/not-found.ts";
import { requestId } from "./middleware/request-id.ts";
import { platformRouter } from "./modules/platform/routes.ts";
import { apiRouter } from "./routes/index.ts";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));
  app.use(requestId);

  app.get("/", (_req, res) => {
    res.status(200).json({ service: "forcarebook-api", status: "ok" });
  });

  app.use("/api", platformRouter);
  app.use("/api/v1", apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export default app;
