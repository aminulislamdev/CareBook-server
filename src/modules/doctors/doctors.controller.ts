import type { Request, Response } from "express";
import { sendSuccess } from "../../lib/api-response.ts";
import { asyncHandler } from "../../lib/async-handler.ts";
import { getPublicDoctor } from "./doctors.service.ts";

export const doctorsController = {
  getPublicDoctor: asyncHandler(async (req: Request, res: Response) => {
    const result = await getPublicDoctor(req.params.doctorId);
    sendSuccess(req, res, result.data, result.meta);
  })
};
