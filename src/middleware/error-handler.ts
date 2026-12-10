import type { NextFunction, Request, Response } from "express";
import { AppError } from "../lib/errors.ts";
import { logger } from "../lib/logger.ts";

/**
 * Single error boundary. Converts known application errors and unknown
 * failures into the documented problem-details contract.
 */
export function errorHandler(error: unknown, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(error);
    return;
  }

  const traceId = req.requestId ?? "unknown";

  if (error instanceof AppError) {
    logger.warn("Request failed", {
      code: error.code,
      status: error.status,
      traceId,
      path: req.originalUrl
    });

    res.status(error.status).json({
      type: `https://forcarebook.example/problems/${error.code.toLowerCase()}`,
      title: error.title,
      status: error.status,
      detail: error.message,
      instance: req.originalUrl,
      code: error.code,
      traceId,
      retryable: error.retryable
    });
    return;
  }

  logger.error("Unhandled error", {
    traceId,
    path: req.originalUrl,
    error: error instanceof Error ? error.message : String(error)
  });

  res.status(500).json({
    type: "https://forcarebook.example/problems/internal-error",
    title: "Internal server error",
    status: 500,
    detail: "Something went wrong. Try again or contact support with the reference.",
    instance: req.originalUrl,
    code: "INTERNAL_ERROR",
    traceId,
    retryable: true
  });
}
