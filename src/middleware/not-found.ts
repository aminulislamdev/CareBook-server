import type { Request, Response } from "express";

/** Final 404 boundary - returns the documented problem-details shape. */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    type: "https://forcarebook.example/problems/not-found",
    title: "Not found",
    status: 404,
    detail: "The requested resource was not found.",
    instance: req.originalUrl,
    code: "NOT_FOUND",
    traceId: req.requestId ?? "unknown",
    retryable: false
  });
}
