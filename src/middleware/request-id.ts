import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";

/**
 * Accepts an incoming X-Request-Id (bounded) or generates one,
 * exposes it on the request, and echoes it on the response.
 */
export function requestId(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header("x-request-id");
  const id = incoming && incoming.length <= 128 ? incoming : randomUUID();

  req.requestId = id;
  res.setHeader("x-request-id", id);
  next();
}
