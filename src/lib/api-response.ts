import type { Request, Response } from "express";

/**
 * Sends the documented success envelope: { data, meta }.
 * `meta.requestId` is always present; list metadata is merged in.
 */
export function sendSuccess<T>(
  req: Request,
  res: Response,
  data: T,
  meta: Record<string, unknown> = {},
  status = 200
): void {
  res.status(status).json({
    data,
    meta: { requestId: req.requestId ?? "unknown", ...meta }
  });
}
