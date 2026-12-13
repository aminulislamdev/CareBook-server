import type { Request, Response } from "express";
import { sendSuccess } from "../../lib/api-response.ts";
import { asyncHandler } from "../../lib/async-handler.ts";
import { bookAppointment } from "./booking.service.ts";

export const bookingController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const result = await bookAppointment(req.user, req.header("idempotency-key"), req.body);
    sendSuccess(req, res, result.data, result.meta, result.replayed ? 200 : 201);
  })
};
