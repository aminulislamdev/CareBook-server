import { Router } from "express";

/** Platform-level routes such as health checks. */
export const platformRouter = Router();

platformRouter.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok" });
});
